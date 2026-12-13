import { randomUUID } from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { EPosPaymentMethod, Prisma } from 'src/generated/prisma/client';
import { ProxyPrismaModel } from 'src/common/pagination/proxy';
import { PaginationData } from 'src/common/pagination/types';
import {
  CreatePosOrderDto,
  FetchPosOrdersDto,
  RefundPosOrderDto,
} from 'src/dto/pos/posOrder.dto';
import { AuditService } from '../audit/audit.service';
import {
  EPSILON,
  formatInvoiceNumber,
  invoiceDebtLabel,
  orderDebtLabel,
  formatOrderNumber,
  formatSaleNumber,
  formatSubscriptionNumber,
  POS_AUDIT,
  round3,
  sumBy,
  todayDateOnly,
} from './pos.utils';
import { creditShare, linesShare, productShare, remainingShare, storedShare } from './points-eligibility';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';
import { StudentPointsService } from '../student/student-points.service';
import { StudentPresenceService } from '../student/student-presence.service';
import { syncRoomPayment } from '../reservation/room-order';
import { linkAppRenewals } from './renewal-link';
import { lockDocuments, lockPosOrder } from './row-locks';
import { sumMoney } from 'src/common/utils/money';
import { reduceDebts, refundPortion, reverseLinePayments, reverseUnlinkedPayments } from './refund-reversal';
import {
  claimSaleRequest,
  earlierSale,
  isRepeatedRequest,
  recordSaleResult,
  saleRequestOf,
  type SaleRequest,
} from './pos-request';

const userSelect = { id: true, firstName: true, lastName: true } satisfies Prisma.UserSelect;
const clientSelect = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
} satisfies Prisma.CreditClientSelect;

const orderListInclude = {
  cashier: { select: userSelect },
  creditClient: { select: clientSelect },
  payments: { select: { id: true, method: true, amount: true } },
  session: { select: { id: true, number: true } },
  refundOf: { select: { id: true, number: true } },
} satisfies Prisma.PosOrderInclude;

const orderDetailInclude = {
  ...orderListInclude,
  lines: {
    orderBy: { id: 'asc' },
    include: { refundLines: { select: { quantity: true } }, accountCharges: { select: { creditId: true, amount: true } } },
  },
  refunds: { select: { id: true, number: true, total: true, createdAt: true } },
} satisfies Prisma.PosOrderInclude;

type OrderDetail = Prisma.PosOrderGetPayload<{ include: typeof orderDetailInclude }>;

function lineTotal(quantity: number, unitPrice: number, discountPct: number): number {
  return round3(quantity * unitPrice * (1 - discountPct / 100));
}

@Injectable()
export class PosOrderService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly studentPointsService: StudentPointsService,
    private readonly presenceService: StudentPresenceService,
  ) {}

  private async recordPresenceForSubscriptions(subscriptionIds: string[]) {
    const unique = [...new Set(subscriptionIds.filter(Boolean))];
    if (unique.length === 0) return;
    const rows = await this.prismaService.subscription.findMany({
      where: { id: { in: unique }, status: 'ACTIVE', deletedAt: null },
      select: {
        id: true,
        clientId: true,
        duration: true,
        unit: true,
        note: true,
        startDate: true,
        activatedAt: true,
      },
    });
    for (const row of rows) {
      await this.presenceService.recordFromActivatedSubscription(row);
    }
  }

  private withRefundable(order: OrderDetail) {
    return {
      ...order,
      lines: order.lines.map(({ refundLines, accountCharges, ...line }) => {
        const refunded = round3(Math.abs(sumBy(refundLines, (r) => r.quantity)));
        return {
          ...line,
          /** Left on the client account when sold. */
          onAccount: sumBy(accountCharges, (c) => c.amount),
          refundedQuantity: refunded,
          refundableQuantity:
            order.status === 'PAID' ? Math.max(0, round3(Number(line.quantity) - refunded)) : 0,
        };
      }),
    };
  }

  /**
   * The open till, held (shared lock) until this sale or refund commits. Sales don't block each
   * other; closing the till waits for them, and one that comes after the close finds none open.
   */
  private async getOpenSession(tx: Prisma.TransactionClient) {
    const [session] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "PosSession" WHERE "status" = 'OPEN' FOR SHARE`;
    if (!session) throw new BadRequestException('No open session');
    return session;
  }

  async list(query: FetchPosOrdersDto, pagination: PaginationData) {
    const search = query.search?.trim();
    const searchNumber = search && /^\d+$/.test(search) ? Number(search) : undefined;
    const createdAt: Prisma.DateTimeFilter | undefined =
      query.from || query.to
        ? {
            ...(query.from && { gte: new Date(query.from) }),
            ...(query.to && { lt: new Date(query.to) }),
          }
        : undefined;

    const where: Prisma.PosOrderWhereInput = {
      ...(query.sessionId && { sessionId: query.sessionId }),
      ...(query.creditClientId && { creditClientId: query.creditClientId }),
      ...(query.status && { status: query.status }),
      ...(createdAt && { createdAt }),
      ...(search && {
        OR: [
          ...(searchNumber !== undefined && searchNumber <= 2147483647
            ? [{ number: searchNumber }]
            : []),
          { creditClient: { firstName: { contains: search, mode: 'insensitive' } } },
          { creditClient: { lastName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };

    const proxied = ProxyPrismaModel(this.prismaService.posOrder as any);
    return proxied.findManyPaginated(
      { where, orderBy: [{ createdAt: 'desc' }], include: orderListInclude },
      pagination,
    );
  }

  async getById(id: string) {
    const order = await this.prismaService.posOrder.findUnique({
      where: { id },
      include: orderDetailInclude,
    });
    if (!order) throw new NotFoundException('Order not found');
    return this.withRefundable(order);
  }

  /**
   * Records a till sale once. With a request number, a repeat (lost answer, double press) gets the
   * sale already recorded instead of selling again.
   */
  async create(dto: CreatePosOrderDto, actorId?: string) {
    const request = saleRequestOf(dto);
    if (!request) return this.createSale(dto, null, actorId);

    const recorded = await this.replaySale(request);
    if (recorded) return recorded;
    try {
      return await this.createSale(dto, request, actorId);
    } catch (error) {
      // The same request was running at the same time and finished first: answer with its sale.
      if (isRepeatedRequest(error)) {
        const winner = await this.replaySale(request);
        if (winner) return winner;
      }
      throw error;
    }
  }

  private async replaySale(request: SaleRequest) {
    const result = await earlierSale(this.prismaService, request);
    if (!result) return null;
    return 'orderId' in result ? this.getById(result.orderId) : result;
  }

  private async createSale(dto: CreatePosOrderDto, request: SaleRequest | null, actorId?: string) {
    const nonZeroPayments = dto.payments.filter((p) => p.amount > 0);
    const isFullCredit =
      nonZeroPayments.length > 0 &&
      nonZeroPayments.every((p) => p.method === 'CLIENT_ACCOUNT') &&
      dto.lines.length > 0 &&
      dto.lines.every((l) => !l.creditId);
    if (isFullCredit) {
      let creditClientId = dto.creditClientId;
      if (!creditClientId) {
        const firstSubId = dto.lines.find((l) => l.subscriptionId)?.subscriptionId;
        const firstSaleId = dto.lines.find((l) => l.saleOrderId)?.saleOrderId;
        const firstInvoiceId = dto.lines.find((l) => l.invoiceId)?.invoiceId;
        if (firstSubId) {
          const sub = await this.prismaService.subscription.findUnique({
            where: { id: firstSubId },
            select: { clientId: true },
          });
          creditClientId = sub?.clientId;
        } else if (firstSaleId) {
          const so = await this.prismaService.saleOrder.findUnique({
            where: { id: firstSaleId },
            select: { clientId: true },
          });
          creditClientId = so?.clientId;
        } else if (firstInvoiceId) {
          const inv = await this.prismaService.invoice.findUnique({
            where: { id: firstInvoiceId },
            select: { clientId: true },
          });
          creditClientId = inv?.clientId;
        }
      }
      if (!creditClientId) {
        throw new BadRequestException('A client is required for client account payments');
      }
      return this.createOnCredit({ lines: dto.lines, creditClientId }, request, actorId);
    }

    const txResult = await this.prismaService.$transaction(async (tx) => {
      await claimSaleRequest(tx, request);
      const presenceSubscriptionIds: string[] = [];
      const session = await this.getOpenSession(tx);
      // Before reading what remains: a second payment of the same document waits here.
      await lockDocuments(tx, {
        invoiceIds: dto.lines.map((l) => l.invoiceId),
        saleOrderIds: dto.lines.map((l) => l.saleOrderId),
        subscriptionIds: dto.lines.map((l) => l.subscriptionId),
        creditIds: dto.lines.map((l) => l.creditId),
      });
      await this.assertNoDocumentTwice(tx, dto.lines);

      const productIds = [
        ...new Set(dto.lines.map((l) => l.productId).filter((id): id is string => !!id)),
      ];
      const products =
        productIds.length > 0
          ? await tx.posProduct.findMany({
              where: { id: { in: productIds }, deletedAt: null, subscriptionDuration: null },
              select: { id: true, name: true, type: true, cost: true, eligibleForPoints: true },
            })
          : [];
      const productById = new Map(products.map((p) => [p.id, p]));
      if (productById.size !== productIds.length) {
        throw new BadRequestException('Some products are unavailable');
      }

      const saleOrderIds = [
        ...new Set(dto.lines.map((l) => l.saleOrderId).filter((id): id is string => !!id)),
      ];
      const saleOrders =
        saleOrderIds.length > 0
          ? await tx.saleOrder.findMany({
              where: { id: { in: saleOrderIds }, deletedAt: null, status: 'CONFIRMED' },
              select: {
                id: true,
                number: true,
                clientId: true,
                total: true,
                amountPaid: true,
                lines: {
                  select: {
                    id: true,
                    productName: true,
                    quantity: true,
                    total: true,
                    product: { select: { eligibleForPoints: true } },
                  },
                },
              },
            })
          : [];
      const saleOrderById = new Map(saleOrders.map((o) => [o.id, o]));
      if (saleOrderById.size !== saleOrderIds.length) {
        throw new BadRequestException('Some sale orders are not confirmed');
      }

      const subscriptionIds = [
        ...new Set(dto.lines.map((l) => l.subscriptionId).filter((id): id is string => !!id)),
      ];
      const subscriptions =
        subscriptionIds.length > 0
          ? await tx.subscription.findMany({
              where: { id: { in: subscriptionIds }, deletedAt: null, status: { in: ['DRAFT', 'ACTIVE'] } },
              select: {
                id: true,
                number: true,
                status: true,
                clientId: true,
                total: true,
                amountPaid: true,
                product: { select: { eligibleForPoints: true } },
              },
            })
          : [];
      const subscriptionById = new Map(subscriptions.map((s) => [s.id, s]));
      if (subscriptionById.size !== subscriptionIds.length) {
        throw new BadRequestException('Some subscriptions cannot be paid');
      }

      const invoiceLines = dto.lines.filter((l) => l.invoiceId);
      const invoiceIds = [...new Set(invoiceLines.map((l) => l.invoiceId!))];
      if (invoiceIds.length !== invoiceLines.length) {
        throw new BadRequestException('An invoice can only be paid once per order');
      }
      const invoices =
        invoiceIds.length > 0
          ? await tx.invoice.findMany({
              where: { id: { in: invoiceIds }, type: 'INVOICE', status: 'POSTED', deletedAt: null },
              select: {
                id: true,
                type: true,
                year: true,
                sequence: true,
                clientId: true,
                total: true,
                amountPaid: true,
                saleOrderId: true,
                subscriptionId: true,
                lines: { select: { total: true, product: { select: { eligibleForPoints: true } } } },
              },
            })
          : [];
      const invoiceById = new Map(invoices.map((i) => [i.id, i]));
      if (invoiceById.size !== invoiceIds.length) {
        throw new BadRequestException('Some invoices cannot be paid');
      }

      const creditLines = dto.lines.filter((l) => l.creditId);
      const creditIds = [...new Set(creditLines.map((l) => l.creditId!))];
      if (creditIds.length !== creditLines.length) {
        throw new BadRequestException('A credit can only be paid once per order');
      }
      const credits =
        creditIds.length > 0
          ? await tx.credit.findMany({
              where: { id: { in: creditIds }, deletedAt: null, client: { deletedAt: null } },
              include: {
                payments: { where: { deletedAt: null }, select: { amount: true } },
                product: { select: { eligibleForPoints: true } },
              },
            })
          : [];
      const creditById = new Map(credits.map((c) => [c.id, c]));
      if (creditById.size !== creditIds.length) {
        throw new BadRequestException('Some credits are unavailable');
      }
      for (const line of creditLines) {
        const credit = creditById.get(line.creditId!)!;
        const remaining = round3(Number(credit.amount) - sumBy(credit.payments, (p) => p.amount));
        if (line.quantity !== 1) throw new BadRequestException('Document lines must have a quantity of 1');
        if (Math.abs(round3(line.unitPrice) - line.unitPrice) > EPSILON) {
          throw new BadRequestException('Credit payments are limited to 3 decimals');
        }
        if (line.unitPrice <= 0 || line.unitPrice > remaining + EPSILON) {
          throw new BadRequestException('Amount exceeds what remains on the credit');
        }
      }

      const lines = dto.lines.map((line) => {
        if (line.invoiceId) {
          if (line.saleOrderId || line.subscriptionId || line.creditId) {
            throw new BadRequestException('An invoice line cannot settle another document');
          }
          if (line.quantity !== 1) throw new BadRequestException('Document lines must have a quantity of 1');
          const invoice = invoiceById.get(line.invoiceId)!;
          return {
            productId: null,
            saleOrderId: null,
            subscriptionId: null,
            creditId: null,
            invoiceId: invoice.id,
            productName: formatInvoiceNumber(invoice.type, invoice.year, invoice.sequence),
            quantity: 1,
            unitPrice: line.unitPrice,
            discountPct: 0,
            total: round3(line.unitPrice),
          };
        }
        if (line.creditId) {
          if (line.saleOrderId || line.subscriptionId) {
            throw new BadRequestException('A credit settlement line cannot settle a document');
          }
          const credit = creditById.get(line.creditId)!;
          return {
            productId: null,
            saleOrderId: null,
            subscriptionId: null,
            invoiceId: null,
            creditId: credit.id,
            productName: credit.description || credit.date.toISOString().slice(0, 10),
            quantity: 1,
            unitPrice: line.unitPrice,
            discountPct: 0,
            total: round3(line.unitPrice),
          };
        }
        if (line.saleOrderId || line.subscriptionId) {
          if (line.saleOrderId && line.subscriptionId) {
            throw new BadRequestException('A line cannot settle a sale order and a subscription');
          }
          if (line.quantity !== 1) throw new BadRequestException('Document lines must have a quantity of 1');
          // Paying a sale order item by item: name the ticket line after the product, taken from the
          // order itself (not from the client), e.g. "American" or "2 × Panini".
          let saleOrderItemName: string | null = null;
          if (line.saleOrderLineId) {
            const item = line.saleOrderId
              ? saleOrderById.get(line.saleOrderId)!.lines.find((orderLine) => orderLine.id === line.saleOrderLineId)
              : undefined;
            if (!item) throw new BadRequestException('This item does not belong to the sale order');
            const quantity = round3(Number(item.quantity));
            saleOrderItemName = quantity === 1 ? item.productName : `${quantity} × ${item.productName}`;
          }
          return {
            productId: null,
            saleOrderId: line.saleOrderId ?? null,
            subscriptionId: line.subscriptionId ?? null,
            creditId: null,
            invoiceId: null,
            productName:
              saleOrderItemName ??
              (line.saleOrderId
                ? formatSaleNumber(saleOrderById.get(line.saleOrderId)!.number)
                : formatSubscriptionNumber(subscriptionById.get(line.subscriptionId!)!.number)),
            quantity: 1,
            unitPrice: line.unitPrice,
            discountPct: 0,
            total: round3(line.unitPrice),
          };
        }
        const discountPct = line.discountPct ?? 0;
        const product = productById.get(line.productId!)!;
        const cost = Number(product.cost);
        return {
          productId: line.productId!,
          saleOrderId: null,
          subscriptionId: null,
          creditId: null,
          invoiceId: null,
          productName: product.name,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          unitCost: cost > 0 ? cost : null,
          discountPct,
          total: lineTotal(line.quantity, line.unitPrice, discountPct),
        };
      });
      // Loyalty points: the share of each line that earns, and of what each document leaves unpaid.
      const saleOrderTillLines = saleOrderIds.length
        ? await tx.posOrderLine.findMany({
            where: { saleOrderId: { in: saleOrderIds } },
            select: { saleOrderId: true, total: true, pointsAmount: true },
          })
        : [];
      const saleOrderShares = new Map(
        saleOrders.map((o) => [
          o.id,
          remainingShare(o, linesShare(o.lines), saleOrderTillLines.filter((l) => l.saleOrderId === o.id)),
        ]),
      );
      const shares = dto.lines.map((line, idx) => {
        if (line.invoiceId) return linesShare(invoiceById.get(line.invoiceId)!.lines);
        if (line.creditId) return creditShare(creditById.get(line.creditId)!);
        if (line.subscriptionId) return productShare(subscriptionById.get(line.subscriptionId)!.product);
        if (line.saleOrderId) {
          const item = saleOrderById.get(line.saleOrderId)!.lines.find((l) => l.id === line.saleOrderLineId);
          return item ? productShare(item.product) : saleOrderShares.get(line.saleOrderId)!;
        }
        return productShare(productById.get(lines[idx].productId!));
      });

      const total = sumBy(lines, (l) => l.total);
      if (total < 0) throw new BadRequestException('Order total cannot be negative');

      const settledBy = (key: 'saleOrderId' | 'subscriptionId' | 'invoiceId') => {
        const settled = new Map<string, number>();
        for (const line of lines) {
          const id = line[key];
          if (id) settled.set(id, round3((settled.get(id) ?? 0) + line.total));
        }
        return settled;
      };
      const settledBySaleOrder = settledBy('saleOrderId');
      const settledBySubscription = settledBy('subscriptionId');
      const settledByInvoice = settledBy('invoiceId');

      const creditClientId =
        dto.creditClientId ??
        invoices[0]?.clientId ??
        saleOrders[0]?.clientId ??
        subscriptions[0]?.clientId ??
        credits[0]?.clientId;
      if (credits.some((c) => c.clientId !== creditClientId)) {
        throw new BadRequestException('The client does not match the credit');
      }
      /** Unpaid rest moved to the client credit account, per document, when a deposit line asks for it. */
      const restToCredit = (
        key: 'saleOrderId' | 'subscriptionId' | 'invoiceId',
        id: string,
        remaining: number,
        amount: number,
      ) => (dto.lines.some((l) => l[key] === id && l.creditRemainder) ? Math.max(0, round3(remaining - amount)) : 0);
      const creditRestBySaleOrder = new Map<string, number>();
      const creditRestBySubscription = new Map<string, number>();
      const creditRestByInvoice = new Map<string, number>();
      for (const [invoiceId, amount] of settledByInvoice) {
        const invoice = invoiceById.get(invoiceId)!;
        const remaining = round3(Number(invoice.total) - Number(invoice.amountPaid));
        if (amount > remaining + EPSILON) {
          throw new BadRequestException('Amount exceeds what remains on the invoice');
        }
        if (creditClientId !== invoice.clientId) {
          throw new BadRequestException('The client does not match the invoice');
        }
        creditRestByInvoice.set(invoiceId, restToCredit('invoiceId', invoiceId, remaining, amount));
      }
      for (const [saleOrderId, amount] of settledBySaleOrder) {
        const saleOrder = saleOrderById.get(saleOrderId)!;
        const remaining = round3(Number(saleOrder.total) - Number(saleOrder.amountPaid));
        if (amount > remaining + EPSILON) {
          throw new BadRequestException('Amount exceeds what remains on the sale order');
        }
        if (creditClientId !== saleOrder.clientId) {
          throw new BadRequestException('The client does not match the sale order');
        }
        creditRestBySaleOrder.set(saleOrderId, restToCredit('saleOrderId', saleOrderId, remaining, amount));
      }
      for (const [subscriptionId, amount] of settledBySubscription) {
        const subscription = subscriptionById.get(subscriptionId)!;
        const remaining = round3(Number(subscription.total) - Number(subscription.amountPaid));
        if (amount > remaining + EPSILON) {
          throw new BadRequestException('Amount exceeds what remains on the subscription');
        }
        if (creditClientId !== subscription.clientId) {
          throw new BadRequestException('The client does not match the subscription');
        }
        creditRestBySubscription.set(subscriptionId, restToCredit('subscriptionId', subscriptionId, remaining, amount));
      }

      const amountFor = (method: EPosPaymentMethod) =>
        sumBy(dto.payments.filter((p) => p.method === method), (p) => p.amount);
      const cash = amountFor('CASH');
      const nonCash = round3(amountFor('BANK') + amountFor('CLIENT_ACCOUNT'));
      const amountPaid = round3(cash + nonCash);

      if (nonCash > total + EPSILON) {
        throw new BadRequestException('Only cash payments can exceed the total');
      }
      if (amountPaid + EPSILON < total) {
        throw new BadRequestException('Payments do not cover the total');
      }
      const change = round3(amountPaid - total);

      const clientAccountAmount = amountFor('CLIENT_ACCOUNT');
      let client: { id: string; firstName: string; lastName: string } | null = null;
      if (creditClientId) {
        client = await tx.creditClient.findFirst({
          where: { id: creditClientId, deletedAt: null },
          select: { id: true, firstName: true, lastName: true },
        });
        if (!client) throw new BadRequestException('Client not found');
      }
      if (clientAccountAmount > 0 && !client) {
        throw new BadRequestException('A client is required for client account payments');
      }
      if (clientAccountAmount > 0 && creditLines.length > 0) {
        throw new BadRequestException('A credit settlement cannot be paid on the client account');
      }

      const isDepositWithCredit = clientAccountAmount > 0;
      const orderTotal = isDepositWithCredit ? round3(total - clientAccountAmount) : total;
      const orderAmountPaid = isDepositWithCredit ? round3(amountPaid - clientAccountAmount) : amountPaid;
      const orderChange = change;
      const actualPayments = isDepositWithCredit
        ? dto.payments.filter((p) => p.method !== 'CLIENT_ACCOUNT' && p.amount > 0)
        : dto.payments;

      /** What of each line is left on the client account, by position in `lines`. */
      const accountPart = lines.map(() => 0);
      let orderLines = lines;
      if (isDepositWithCredit) {
        const ratio = total > 0 ? orderTotal / total : 1;
        let running = 0;
        orderLines = lines.map((l, idx) => {
          const isLast = idx === lines.length - 1;
          const lineTot = isLast ? round3(orderTotal - running) : round3(Number(l.total) * ratio);
          running = round3(running + lineTot);
          const qty = Number(l.quantity) || 1;
          accountPart[idx] = sumMoney([l.total, -lineTot]);
          // The stored price is before the discount, as on any line: a refund must not discount twice.
          const kept = 1 - l.discountPct / 100;
          const unitPr = kept > 0 ? round3(lineTot / qty / kept) : l.unitPrice;
          const hasAcompte = l.productName.toLowerCase().includes('acompte');
          return {
            ...l,
            productName: hasAcompte ? l.productName : `${l.productName} (Acompte)`,
            unitPrice: unitPr,
            total: lineTot,
          };
        });
      }

      const lineIds = lines.map(() => randomUUID());

      const created = await tx.posOrder.create({
        data: {
          sessionId: session.id,
          cashierId: actorId || null,
          creditClientId: client?.id ?? null,
          note: dto.note?.trim() || null,
          total: orderTotal,
          amountPaid: orderAmountPaid,
          change: orderChange,
          lines: {
            create: orderLines.map((line, idx) => ({
              ...line,
              id: lineIds[idx],
              pointsAmount: round3(line.total * shares[idx]),
            })),
          },
          payments: {
            create: actualPayments.map((p) => ({ method: p.method, amount: p.amount })),
          },
        },
        include: {
          payments: true,
          lines: { select: { id: true, creditId: true, invoiceId: true, total: true } },
          creditClient: { select: { id: true, firstName: true, lastName: true } },
        },
      });

      for (const line of created.lines) {
        if (!line.creditId) continue;
        await tx.creditPayment.create({
          data: {
            creditId: line.creditId,
            date: todayDateOnly(),
            amount: round3(Number(line.total)).toFixed(3),
            note: `Caisse - Commande ${formatOrderNumber(created.number)}`,
            posOrderLineId: line.id,
          },
        });
      }

      if (clientAccountAmount > 0 && client) {
        const lineNames = lines.map((l) => l.productName).join(', ');
        await tx.credit.create({
          data: {
            clientId: client.id,
            date: todayDateOnly(),
            amount: clientAccountAmount.toFixed(3),
            description: `Reste ${lineNames} - Commande ${formatOrderNumber(created.number)}`,
            pointsShare: storedShare(
              accountPart.reduce((sum, amount, idx) => sum + amount * shares[idx], 0) / sumMoney(accountPart),
            ),
            accountCharges: {
              create: accountPart.flatMap((amount, idx) => (amount > 0 ? [{ lineId: lineIds[idx], amount }] : [])),
            },
          },
        });
      }

      const stockDecrements = new Map<string, number>();
      for (const line of lines) {
        if (!line.productId) continue;
        stockDecrements.set(line.productId, (stockDecrements.get(line.productId) ?? 0) + line.quantity);
      }
      for (const [productId, quantity] of stockDecrements) {
        await tx.posProduct.update({
          where: { id: productId },
          data: { stockQty: { decrement: quantity } },
        });
      }

      const today = todayDateOnly();
      const invoiceMethod = cash > 0 ? 'CASH' : 'BANK';
      /** Puts one till line on its order's or subscription's invoice, so a refund can find it. */
      const payLinkedInvoice = async (
        origin: Prisma.InvoiceWhereInput,
        lineId: string,
        money: number,
        onAccount: number,
      ) => {
        const invoice = await tx.invoice.findFirst({
          where: { ...origin, type: 'INVOICE', status: { not: 'CANCELLED' }, deletedAt: null },
          select: { id: true, total: true, amountPaid: true },
        });
        if (!invoice) return;
        const remaining = Math.max(0, sumMoney([invoice.total, -invoice.amountPaid]));
        const moneyPart = Math.min(money, remaining);
        const accountPaid = Math.min(onAccount, sumMoney([remaining, -moneyPart]));
        const parts = [
          { method: invoiceMethod, amount: moneyPart },
          { method: 'CLIENT_ACCOUNT', amount: accountPaid },
        ] as const;
        for (const part of parts) {
          if (part.amount <= 0) continue;
          await tx.invoicePayment.create({
            data: {
              invoiceId: invoice.id,
              date: today,
              method: part.method,
              amount: part.amount,
              note: `Caisse - Commande ${formatOrderNumber(created.number)}`,
              createdById: actorId || null,
              posOrderLineId: lineId,
            },
          });
        }
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { amountPaid: { increment: sumMoney([moneyPart, accountPaid]) } },
        });
      };

      /** Every line paying a document goes on its invoice; the rest moved to the account goes with the last. */
      const payDocumentLines = async (key: 'saleOrderId' | 'subscriptionId', id: string, rest: number) => {
        const own = lines.flatMap((line, idx) => (line[key] === id ? [idx] : []));
        for (const idx of own) {
          const onAccount = sumMoney([accountPart[idx], idx === own[own.length - 1] ? rest : 0]);
          await payLinkedInvoice({ [key]: id }, lineIds[idx], round3(orderLines[idx].total), onAccount);
        }
        return lineIds[own[own.length - 1]];
      };

      const creditRest = async (documentNumber: string, amount: number, lineId: string, share: number) => {
        if (amount <= 0) return;
        await tx.credit.create({
          data: {
            clientId: client!.id,
            date: today,
            amount: amount.toFixed(3),
            description: `Reste ${documentNumber} - Commande ${formatOrderNumber(created.number)}`,
            pointsShare: storedShare(share),
            accountCharges: { create: [{ lineId, amount }] },
          },
        });
      };

      for (const line of created.lines) {
        if (!line.invoiceId) continue;
        const invoice = invoiceById.get(line.invoiceId)!;
        const originalLine = lines.find((l) => l.invoiceId === line.invoiceId);
        const originalAmount = originalLine ? round3(Number(originalLine.total)) : round3(Number(line.total));
        const amount = round3(Number(line.total));
        const invoiceCreditRest = creditRestByInvoice.get(invoice.id) ?? 0;
        const depositCreditRest = round3(originalAmount - amount);
        const rest = round3(invoiceCreditRest + depositCreditRest);
        const paid = round3(amount + rest);
        const payment = {
          invoiceId: invoice.id,
          date: today,
          note: `Caisse - Commande ${formatOrderNumber(created.number)}`,
          createdById: actorId || null,
          posOrderLineId: line.id,
        };
        await tx.invoicePayment.create({ data: { ...payment, method: invoiceMethod, amount } });
        if (depositCreditRest > 0) {
          await tx.invoicePayment.create({ data: { ...payment, method: 'CLIENT_ACCOUNT', amount: depositCreditRest } });
        }
        if (invoiceCreditRest > 0) {
          await tx.invoicePayment.create({ data: { ...payment, method: 'CLIENT_ACCOUNT', amount: invoiceCreditRest } });
          await creditRest(
            formatInvoiceNumber(invoice.type, invoice.year, invoice.sequence),
            invoiceCreditRest,
            line.id,
            linesShare(invoice.lines),
          );
        }
        await tx.invoice.update({ where: { id: invoice.id }, data: { amountPaid: { increment: paid } } });
        if (invoice.saleOrderId) {
          await tx.saleOrder.update({
            where: { id: invoice.saleOrderId },
            data: { amountPaid: { increment: paid } },
          });
        }
        if (invoice.subscriptionId) {
          await tx.subscription.update({
            where: { id: invoice.subscriptionId },
            data: { amountPaid: { increment: paid } },
          });
          const activated = await tx.subscription.updateMany({
            where: { id: invoice.subscriptionId, status: 'DRAFT' },
            data: { status: 'ACTIVE', activatedAt: new Date() },
          });
          if (activated.count > 0) presenceSubscriptionIds.push(invoice.subscriptionId);
        }
      }

      for (const [saleOrderId, amount] of settledBySaleOrder) {
        const rest = creditRestBySaleOrder.get(saleOrderId) ?? 0;
        await tx.saleOrder.update({
          where: { id: saleOrderId },
          data: { amountPaid: { increment: round3(amount + rest) } },
        });
        const lineId = await payDocumentLines('saleOrderId', saleOrderId, rest);
        await creditRest(
          formatSaleNumber(saleOrderById.get(saleOrderId)!.number),
          rest,
          lineId,
          saleOrderShares.get(saleOrderId)!,
        );
      }
      for (const [subscriptionId, amount] of settledBySubscription) {
        const subscription = subscriptionById.get(subscriptionId)!;
        const rest = creditRestBySubscription.get(subscriptionId) ?? 0;
        await tx.subscription.update({
          where: { id: subscriptionId },
          data: {
            amountPaid: { increment: round3(amount + rest) },
            ...(subscription.status === 'DRAFT' && { status: 'ACTIVE', activatedAt: new Date() }),
          },
        });
        if (subscription.status === 'DRAFT') presenceSubscriptionIds.push(subscriptionId);
        const lineId = await payDocumentLines('subscriptionId', subscriptionId, rest);
        await creditRest(
          formatSubscriptionNumber(subscription.number),
          rest,
          lineId,
          productShare(subscription.product),
        );
      }

      // Same transaction as the sale: either both are saved or neither is.
      // Points count the money collected for eligible products only.
      const pointsAward = await this.studentPointsService.awardPosPurchase(tx, {
        ...created,
        total: sumMoney(orderLines.map((l, idx) => round3(l.total * shares[idx]))),
      });

      await syncRoomPayment(tx, dto.lines);
      await linkAppRenewals(tx, presenceSubscriptionIds);
      await recordSaleResult(tx, request, { orderId: created.id, orderNumber: created.number });

      return { created, presenceSubscriptionIds, pointsAward };
    }, { maxWait: 10000, timeout: 30000 });

    const order = txResult.created;
    // Committed: now the student (and whoever invited them) can be told about their points.
    this.studentPointsService.notifyAward(txResult.pointsAward);
    await this.recordPresenceForSubscriptions(txResult.presenceSubscriptionIds);

    const clientPart = order.creditClient
      ? ` · Client : ${order.creditClient.firstName} ${order.creditClient.lastName}`
      : '';
    await this.auditService.log({
      entityType: POS_AUDIT.order,
      entityId: order.id,
      action: 'CREATE',
      userId: actorId,
      summary: `Commande caisse N° ${formatOrderNumber(order.number)} payée · Total : ${formatAuditMoney(order.total)}${clientPart}`,
      metadata: {
        orderNumber: order.number,
        total: Number(order.total),
        client: order.creditClient
          ? `${order.creditClient.firstName} ${order.creditClient.lastName}`
          : undefined,
      },
    });

    return this.getById(order.id);
  }

  /** An invoice and its own order or subscription carry the same money: one request pays one of them. */
  private async assertNoDocumentTwice(tx: Prisma.TransactionClient, lines: CreatePosOrderDto['lines']) {
    const invoiceIds = lines.map((l) => l.invoiceId).filter((id): id is string => !!id);
    if (invoiceIds.length === 0) return;
    if (new Set(invoiceIds).size !== invoiceIds.length) {
      throw new BadRequestException('An invoice can only be paid once per order');
    }
    const invoices = await tx.invoice.findMany({
      where: { id: { in: invoiceIds } },
      select: { saleOrderId: true, subscriptionId: true },
    });
    const clash = invoices.some((invoice) =>
      lines.some(
        (l) =>
          (invoice.saleOrderId && l.saleOrderId === invoice.saleOrderId) ||
          (invoice.subscriptionId && l.subscriptionId === invoice.subscriptionId),
      ),
    );
    if (clash) throw new BadRequestException('An invoice and its own order cannot both be paid at once');
  }

  /** Items paid fully on client credit become credits, not a register order. */
  private async createOnCredit(
    dto: { lines: CreatePosOrderDto['lines']; creditClientId: string },
    request: SaleRequest | null,
    actorId?: string,
  ) {
    const { client, credits, presenceSubscriptionIds } = await this.prismaService.$transaction(async (tx) => {
      await claimSaleRequest(tx, request);
      const presenceSubscriptionIds: string[] = [];
      const client = await tx.creditClient.findFirst({
        where: { id: dto.creditClientId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true },
      });
      if (!client) throw new BadRequestException('Client not found');
      await lockDocuments(tx, {
        invoiceIds: dto.lines.map((l) => l.invoiceId),
        saleOrderIds: dto.lines.map((l) => l.saleOrderId),
        subscriptionIds: dto.lines.map((l) => l.subscriptionId),
      });

      if (dto.lines.some((l) => l.creditId)) {
        throw new BadRequestException('A credit settlement cannot be paid on the client account');
      }
      if (dto.lines.some((l) => [l.saleOrderId, l.subscriptionId, l.invoiceId].filter(Boolean).length > 1)) {
        throw new BadRequestException('A line can settle only one document');
      }
      await this.assertNoDocumentTwice(tx, dto.lines);
      /** What this request has already put on each document, so two lines can't each take the full balance. */
      const taken = new Map<string, number>();
      const take = (id: string, documentTotal: Prisma.Decimal, documentPaid: Prisma.Decimal, amount: number, name: string) => {
        if (amount <= 0) throw new BadRequestException('Credit amount must be positive');
        const used = sumMoney([taken.get(id) ?? 0, amount]);
        if (used > sumMoney([documentTotal, -documentPaid]) + EPSILON) {
          throw new BadRequestException(`Amount exceeds what remains on the ${name}`);
        }
        taken.set(id, used);
      };

      const today = todayDateOnly();
      const credits: { id: string; amount: Prisma.Decimal }[] = [];

      const payLinkedInvoice = async (origin: Prisma.InvoiceWhereInput, amount: number) => {
        const invoice = await tx.invoice.findFirst({
          where: { ...origin, type: 'INVOICE', status: { not: 'CANCELLED' }, deletedAt: null },
          select: { id: true, total: true, amountPaid: true },
        });
        const invoiceAmount = invoice
          ? round3(Math.min(amount, Number(invoice.total) - Number(invoice.amountPaid)))
          : 0;
        if (!invoice || invoiceAmount <= 0) return;
        await tx.invoicePayment.create({
          data: {
            invoiceId: invoice.id,
            date: today,
            method: 'CLIENT_ACCOUNT',
            amount: invoiceAmount,
            note: 'Caisse - Crédit',
            createdById: actorId || null,
          },
        });
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { amountPaid: { increment: invoiceAmount } },
        });
      };

      // 1. Process Subscription lines
      const subscriptionLines = dto.lines.filter((l) => l.subscriptionId);
      if (subscriptionLines.length > 0) {
        const subscriptionIds = [
          ...new Set(subscriptionLines.map((l) => l.subscriptionId as string)),
        ];
        const subscriptions = await tx.subscription.findMany({
          where: { id: { in: subscriptionIds }, deletedAt: null, status: { in: ['DRAFT', 'ACTIVE'] } },
          include: { product: { select: { eligibleForPoints: true } } },
        });
        const subscriptionById = new Map(subscriptions.map((s) => [s.id, s]));
        if (subscriptionById.size !== subscriptionIds.length) {
          throw new BadRequestException('Some subscriptions are unavailable');
        }
        for (const s of subscriptions) {
          if (s.clientId !== client.id) {
            throw new BadRequestException('The client does not match the subscription');
          }
        }
        for (const line of subscriptionLines) {
          const subscription = subscriptionById.get(line.subscriptionId!)!;
          const amount = lineTotal(line.quantity, line.unitPrice, line.discountPct ?? 0);
          take(subscription.id, subscription.total, subscription.amountPaid, amount, 'subscription');
          await tx.subscription.update({
            where: { id: subscription.id },
            data: {
              amountPaid: { increment: amount },
              ...(subscription.status === 'DRAFT' && { status: 'ACTIVE', activatedAt: new Date() }),
            },
          });
          if (subscription.status === 'DRAFT') presenceSubscriptionIds.push(subscription.id);
          await payLinkedInvoice({ subscriptionId: subscription.id }, amount);
          credits.push(
            await tx.credit.create({
              data: {
                clientId: client.id,
                date: today,
                amount: amount.toFixed(3),
                description: `Abonnement ${formatSubscriptionNumber(subscription.number)} - ${subscription.productName}`,
                pointsShare: productShare(subscription.product),
              },
              select: { id: true, amount: true },
            }),
          );
        }
      }

      // 2. Process Sale Order lines
      const saleOrderLines = dto.lines.filter((l) => l.saleOrderId);
      if (saleOrderLines.length > 0) {
        const saleOrderIds = [...new Set(saleOrderLines.map((l) => l.saleOrderId as string))];
        const saleOrders = await tx.saleOrder.findMany({
          where: { id: { in: saleOrderIds }, deletedAt: null, status: 'CONFIRMED' },
          select: {
            id: true,
            number: true,
            clientId: true,
            total: true,
            amountPaid: true,
            lines: { select: { id: true, total: true, product: { select: { eligibleForPoints: true } } } },
          },
        });
        const saleOrderTillLines = await tx.posOrderLine.findMany({
          where: { saleOrderId: { in: saleOrderIds } },
          select: { saleOrderId: true, total: true, pointsAmount: true },
        });
        const saleOrderById = new Map(saleOrders.map((o) => [o.id, o]));
        if (saleOrderById.size !== saleOrderIds.length) {
          throw new BadRequestException('Some sale orders are unavailable');
        }
        for (const so of saleOrders) {
          if (so.clientId !== client.id) {
            throw new BadRequestException('The client does not match the sale order');
          }
        }
        for (const line of saleOrderLines) {
          const saleOrder = saleOrderById.get(line.saleOrderId!)!;
          const amount = lineTotal(line.quantity, line.unitPrice, line.discountPct ?? 0);
          take(saleOrder.id, saleOrder.total, saleOrder.amountPaid, amount, 'sale order');
          await tx.saleOrder.update({
            where: { id: saleOrder.id },
            data: { amountPaid: { increment: amount } },
          });
          await payLinkedInvoice({ saleOrderId: saleOrder.id }, amount);
          credits.push(
            await tx.credit.create({
              data: {
                clientId: client.id,
                date: today,
                amount: amount.toFixed(3),
                description: orderDebtLabel(saleOrder.number),
                pointsShare: storedShare(
                  saleOrder.lines.some((item) => item.id === line.saleOrderLineId)
                    ? productShare(saleOrder.lines.find((item) => item.id === line.saleOrderLineId)!.product)
                    : remainingShare(
                        saleOrder,
                        linesShare(saleOrder.lines),
                        saleOrderTillLines.filter((l) => l.saleOrderId === saleOrder.id),
                      ),
                ),
              },
              select: { id: true, amount: true },
            }),
          );
        }
      }

      // 3. Process Invoice lines
      const invoiceLines = dto.lines.filter((l) => l.invoiceId);
      if (invoiceLines.length > 0) {
        const invoiceIds = [...new Set(invoiceLines.map((l) => l.invoiceId as string))];
        const invoices = await tx.invoice.findMany({
          where: { id: { in: invoiceIds }, deletedAt: null, status: 'POSTED', type: 'INVOICE' },
          select: {
            id: true,
            type: true,
            year: true,
            sequence: true,
            clientId: true,
            total: true,
            amountPaid: true,
            saleOrderId: true,
            subscriptionId: true,
            lines: { select: { total: true, product: { select: { eligibleForPoints: true } } } },
          },
        });
        const invoiceById = new Map(invoices.map((i) => [i.id, i]));
        if (invoiceById.size !== invoiceIds.length) {
          throw new BadRequestException('Some invoices are unavailable');
        }
        for (const inv of invoices) {
          if (inv.clientId !== client.id) {
            throw new BadRequestException('The client does not match the invoice');
          }
        }
        for (const line of invoiceLines) {
          const invoice = invoiceById.get(line.invoiceId!)!;
          const amount = lineTotal(line.quantity, line.unitPrice, line.discountPct ?? 0);
          take(invoice.id, invoice.total, invoice.amountPaid, amount, 'invoice');
          await tx.invoicePayment.create({
            data: {
              invoiceId: invoice.id,
              date: today,
              method: 'CLIENT_ACCOUNT',
              amount,
              note: 'Caisse - Crédit',
              createdById: actorId || null,
            },
          });
          await tx.invoice.update({
            where: { id: invoice.id },
            data: { amountPaid: { increment: amount } },
          });
          if (invoice.saleOrderId) {
            await tx.saleOrder.update({
              where: { id: invoice.saleOrderId },
              data: { amountPaid: { increment: amount } },
            });
          }
          if (invoice.subscriptionId) {
            await tx.subscription.update({
              where: { id: invoice.subscriptionId },
              data: { amountPaid: { increment: amount } },
            });
            // Only a draft becomes active; a cancelled subscription stays cancelled.
            const activated = await tx.subscription.updateMany({
              where: { id: invoice.subscriptionId, status: 'DRAFT' },
              data: { status: 'ACTIVE', activatedAt: new Date() },
            });
            if (activated.count > 0) presenceSubscriptionIds.push(invoice.subscriptionId);
          }
          credits.push(
            await tx.credit.create({
              data: {
                clientId: client.id,
                date: today,
                amount: amount.toFixed(3),
                description: invoiceDebtLabel(invoice),
                pointsShare: storedShare(linesShare(invoice.lines)),
              },
              select: { id: true, amount: true },
            }),
          );
        }
      }

      // 4. Process Product lines
      const productLines = dto.lines.filter(
        (l) => l.productId && !l.saleOrderId && !l.subscriptionId && !l.invoiceId,
      );
      if (productLines.length > 0) {
        const productIds = [...new Set(productLines.map((l) => l.productId as string))];
        const products = await tx.posProduct.findMany({
          where: { id: { in: productIds }, deletedAt: null, subscriptionDuration: null },
          select: { id: true, name: true, eligibleForPoints: true },
        });
        const productById = new Map(products.map((p) => [p.id, p]));
        if (productById.size !== productIds.length) {
          throw new BadRequestException('Some products are unavailable');
        }
        for (const line of productLines) {
          if (line.quantity <= 0) throw new BadRequestException('Returns cannot be sold on credit');
          const amount = round3(lineTotal(line.quantity, line.unitPrice, line.discountPct ?? 0));
          if (amount <= 0) throw new BadRequestException('Credit amount must be positive');
          const product = productById.get(line.productId!)!;
          await tx.posProduct.update({
            where: { id: product.id },
            data: { stockQty: { decrement: line.quantity } },
          });
          credits.push(
            await tx.credit.create({
              data: {
                clientId: client.id,
                date: today,
                amount: amount.toFixed(3),
                description: line.quantity === 1 ? product.name : `${line.quantity} x ${product.name}`,
                productId: product.id,
                quantity: line.quantity,
                pointsShare: productShare(product),
              },
              select: { id: true, amount: true },
            }),
          );
        }
      }

      await syncRoomPayment(tx, dto.lines);
      await linkAppRenewals(tx, presenceSubscriptionIds);
      await recordSaleResult(tx, request, {
        onCredit: true,
        clientId: client.id,
        count: credits.length,
        total: round3(sumBy(credits, (c) => c.amount)),
      });

      return { client, credits, presenceSubscriptionIds };
    }, { maxWait: 10000, timeout: 30000 });

    await this.recordPresenceForSubscriptions(presenceSubscriptionIds);

    for (const credit of credits) {
      await this.auditService.log({
        entityType: 'CREDIT',
        entityId: credit.id,
        action: 'CREATE',
        userId: actorId,
        summary: `Vente caisse à crédit : ${client.firstName} ${client.lastName} · Montant : ${formatAuditMoney(credit.amount)}`,
        metadata: {
          clientId: client.id,
          clientName: `${client.firstName} ${client.lastName}`,
          amount: Number(credit.amount),
        },
      });
    }
    return {
      onCredit: true as const,
      clientId: client.id,
      count: credits.length,
      total: round3(sumBy(credits, (c) => c.amount)),
    };
  }

  async refund(id: string, dto: RefundPosOrderDto, actorId?: string) {
    const { refund, original, total } = await this.prismaService.$transaction(async (tx) => {
      // Lock the sale before counting what was already refunded: two refunds can't both pass.
      await lockPosOrder(tx, id);
      const found = await tx.posOrder.findUnique({ where: { id }, include: orderDetailInclude });
      if (!found) throw new NotFoundException('Order not found');
      const original = this.withRefundable(found);
      await lockDocuments(tx, {
        invoiceIds: original.lines.map((l) => l.invoiceId),
        saleOrderIds: original.lines.map((l) => l.saleOrderId),
        subscriptionIds: original.lines.map((l) => l.subscriptionId),
        creditIds: [
          ...original.lines.map((l) => l.creditId),
          ...found.lines.flatMap((l) => l.accountCharges.map((c) => c.creditId)),
        ],
      });
      if (original.status !== 'PAID') {
        throw new BadRequestException('Only paid orders can be refunded');
      }
      const session = await this.getOpenSession(tx);
      const lineById = new Map(original.lines.map((l) => [l.id, l]));
      const chargesByLine = new Map(found.lines.map((l) => [l.id, l.accountCharges]));
      /** Per refunded line, what comes off the account; and per debt, the same added up. */
      const accountByLine = new Map<string, number>();
      const debtReductions = new Map<string, number>();

      const refundLines = dto.lines.map((requested) => {
        const line = lineById.get(requested.lineId);
        if (!line) throw new BadRequestException('Line does not belong to this order');
        if (requested.quantity > line.refundableQuantity + EPSILON) {
          throw new BadRequestException('Refund quantity exceeds the remaining quantity');
        }
        if ((line.creditId || line.invoiceId) && Math.abs(requested.quantity - line.refundableQuantity) > EPSILON) {
          throw new BadRequestException('Credit and invoice settlements can only be refunded in full');
        }
        const unitPrice = Number(line.unitPrice);
        const discountPct = Number(line.discountPct);
        const portion = (amount: number) =>
          refundPortion(amount, Number(line.quantity), line.refundedQuantity, requested.quantity);
        for (const charge of chargesByLine.get(line.id) ?? []) {
          const off = portion(Number(charge.amount));
          accountByLine.set(line.id, sumMoney([accountByLine.get(line.id) ?? 0, off]));
          debtReductions.set(charge.creditId, sumMoney([debtReductions.get(charge.creditId) ?? 0, off]));
        }
        return {
          productId: line.productId,
          saleOrderId: line.saleOrderId,
          subscriptionId: line.subscriptionId,
          creditId: line.creditId,
          invoiceId: line.invoiceId,
          productName: line.productName,
          quantity: -requested.quantity,
          unitPrice,
          unitCost: line.unitCost,
          discountPct,
          // What the line actually cost, not price and discount worked out again.
          total: -portion(Number(line.total)),
          // The same part of what the line earned points on (null: all of it, as on the sale).
          pointsAmount: line.pointsAmount === null ? null : -portion(Number(line.pointsAmount)),
          refundOfLineId: line.id,
        };
      });
      const total = sumBy(refundLines, (l) => l.total);

      const created = await tx.posOrder.create({
        data: {
          sessionId: session.id,
          cashierId: actorId || null,
          creditClientId: original.creditClientId,
          status: 'REFUND',
          refundOfId: original.id,
          total,
          amountPaid: total,
          change: 0,
          lines: { create: refundLines },
          payments: { create: [{ method: dto.method, amount: total }] },
        },
      });

      const stockIncrements = new Map<string, number>();
      for (const line of refundLines) {
        if (!line.productId) continue;
        stockIncrements.set(
          line.productId,
          (stockIncrements.get(line.productId) ?? 0) + (-line.quantity),
        );
      }
      for (const [productId, quantity] of stockIncrements) {
        await tx.posProduct.update({
          where: { id: productId },
          data: { stockQty: { increment: quantity } },
        });
      }

      for (const line of refundLines) {
        const money = Math.abs(line.total);
        const onAccount = accountByLine.get(line.refundOfLineId) ?? 0;
        const settled = sumMoney([money, onAccount]);
        if (line.saleOrderId) {
          await tx.saleOrder.update({
            where: { id: line.saleOrderId },
            data: { amountPaid: { decrement: settled } },
          });
        }
        if (line.subscriptionId) {
          await tx.subscription.update({
            where: { id: line.subscriptionId },
            data: { amountPaid: { decrement: settled } },
          });
        }
        if (line.saleOrderId || line.subscriptionId) {
          const linked = await reverseLinePayments(tx, line.refundOfLineId, money, onAccount);
          if (!linked) await reverseUnlinkedPayments(tx, line, original.number, settled);
        }
        if (line.creditId) {
          await tx.creditPayment.updateMany({
            where: { posOrderLineId: line.refundOfLineId, deletedAt: null },
            data: { deletedAt: new Date() },
          });
        }
        if (line.invoiceId) {
          await reverseLinePayments(tx, line.refundOfLineId, money, onAccount);
          const invoice = await tx.invoice.findUniqueOrThrow({
            where: { id: line.invoiceId },
            select: { saleOrderId: true, subscriptionId: true },
          });
          if (invoice.saleOrderId) {
            await tx.saleOrder.update({
              where: { id: invoice.saleOrderId },
              data: { amountPaid: { decrement: settled } },
            });
          }
          if (invoice.subscriptionId) {
            await tx.subscription.update({
              where: { id: invoice.subscriptionId },
              data: { amountPaid: { decrement: settled } },
            });
          }
        }
      }
      await reduceDebts(tx, debtReductions);
      await syncRoomPayment(tx, refundLines);
      // Same transaction as the refund: the points the refunded part earned are taken back.
      await this.studentPointsService.reverseForRefund(
        tx,
        { id: created.id, total: sumBy(refundLines, (l) => l.pointsAmount ?? l.total) },
        original.id,
      );

      return { refund: created, original, total };
    }, { maxWait: 10000, timeout: 30000 });

    await this.auditService.log({
      entityType: POS_AUDIT.order,
      entityId: refund.id,
      action: 'CREATE',
      userId: actorId,
      summary: `Remboursement N° ${formatOrderNumber(refund.number)} de la commande N° ${formatOrderNumber(original.number)} · Montant : ${formatAuditMoney(total)}`,
      metadata: {
        refundOrderNumber: refund.number,
        originalOrderNumber: original.number,
        total,
      },
    });
    return this.getById(refund.id);
  }
}
