import { assertNoHistory } from 'src/common/history/assert-no-history';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ESaleOrderStatus, Prisma } from 'src/generated/prisma/client';
import { ProxyPrismaModel } from 'src/common/pagination/proxy';
import { PaginationData } from 'src/common/pagination/types';
import { FetchSaleOrdersDto, SaveSaleOrderDto } from 'src/dto/pos/posSale.dto';
import { AuditService } from '../audit/audit.service';
import { orderReadyPush, roomCancelledPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { roomOrderLine } from '../reservation/room-order';
import { StudentPointsService } from '../student/student-points.service';
import {
  buildDocumentLines,
  formatSaleNumber,
  EPSILON,
  isPointsSettledDocument,
  POS_AUDIT,
  round3,
  STAMP_DUTY,
  todayDateOnly,
  toDateOnly,
  staffNote,
  ESPACE_BUVETTE_NOTE,
  ESPACE_PRESENCE_REWARD_NOTE,
  ESPACE_REWARD_NOTE,
  ESPACE_WHEEL_REWARD_NOTE,
} from './pos.utils';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';
import { sumMoney } from 'src/common/utils/money';
import { accountDebtsWhere, RemovedDebt, takeOffAccount } from './account-debts';
import { lockDocuments } from './row-locks';

const userSelect = { id: true, firstName: true, lastName: true } satisfies Prisma.UserSelect;
const clientSelect = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  email: true,
  address: true,
  taxId: true,
  cin: true,
} satisfies Prisma.CreditClientSelect;

const listInclude = {
  // With the photo of the client's account, for the till's picker.
  client: { select: { ...clientSelect, user: { select: { imageUrl: true } } } },
  salesperson: { select: userSelect },
  // Item names for list captions (e.g. the till's order picker): "American, 2 × Panini".
  lines: { orderBy: { sortOrder: 'asc' }, select: { productName: true, quantity: true } },
} satisfies Prisma.SaleOrderInclude;

const detailInclude = {
  ...listInclude,
  lines: { orderBy: { sortOrder: 'asc' } },
  invoices: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, type: true, status: true, year: true, sequence: true, total: true },
  },
} satisfies Prisma.SaleOrderInclude;

const EDITABLE_STATUSES: ESaleOrderStatus[] = ['DRAFT', 'SENT'];

@Injectable()
export class PosSaleOrderService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly studentPointsService: StudentPointsService,
    private readonly pushService: PushService,
  ) {}

  private async log(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', summary: string, actorId?: string) {
    await this.auditService.log({ entityType: POS_AUDIT.saleOrder, entityId, action, userId: actorId, summary });
  }

  private async findOrThrow(id: string) {
    const order = await this.prismaService.saleOrder.findFirst({
      where: { id, deletedAt: null },
      include: detailInclude,
    });
    if (!order) throw new NotFoundException('Sale order not found');
    return order;
  }

  private async assertClient(clientId: string) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id: clientId, deletedAt: null },
      select: { id: true },
    });
    if (!client) throw new BadRequestException('Client not found');
  }

  private async assertProducts(productIds: (string | null | undefined)[]) {
    const ids = [...new Set(productIds.filter((id): id is string => !!id))];
    if (!ids.length) return;
    const count = await this.prismaService.posProduct.count({
      where: { id: { in: ids }, deletedAt: null },
    });
    if (count !== ids.length) throw new BadRequestException('Some products are unavailable');
  }

  async list(query: FetchSaleOrdersDto, pagination: PaginationData) {
    const search = query.search?.trim();
    const digits = search?.replace(/^s/i, '');
    const searchNumber = digits && /^\d+$/.test(digits) ? Number(digits) : undefined;
    const where: Prisma.SaleOrderWhereInput = {
      deletedAt: null,
      ...(query.status && { status: query.status }),
      ...(query.clientId && { clientId: query.clientId }),
      ...((query.from || query.to) && {
        orderDate: {
          ...(query.from && { gte: new Date(query.from) }),
          ...(query.to && { lt: new Date(query.to) }),
        },
      }),
      ...(query.payable && {
        status: 'CONFIRMED',
        OR: [
          // Money still owed.
          { amountPaid: { lt: this.prismaService.saleOrder.fields.total } },
          // Student-space rewards: already paid with points or attendance, waiting to be handed over.
          { note: { in: [ESPACE_REWARD_NOTE, ESPACE_PRESENCE_REWARD_NOTE, ESPACE_WHEEL_REWARD_NOTE] }, handedOverAt: null },
        ],
      }),
      ...(search && {
        OR: [
          ...(searchNumber !== undefined && searchNumber <= 2147483647 ? [{ number: searchNumber }] : []),
          { client: { firstName: { contains: search, mode: 'insensitive' } } },
          { client: { lastName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };
    const proxied = ProxyPrismaModel(this.prismaService.saleOrder as any);
    return proxied.findManyPaginated(
      {
        where,
        orderBy:
          query.sortBy === 'total'
            ? [{ total: query.sortOrder ?? 'desc' }, { number: 'desc' }]
            : [{ orderDate: query.sortOrder ?? 'desc' }, { number: query.sortOrder ?? 'desc' }],
        include: listInclude,
      },
      pagination,
    );
  }

  /** With what of it sits on the client's account: an order paid only that way can still be cancelled. */
  async getById(id: string) {
    const order = await this.findOrThrow(id);
    if (!(Number(order.amountPaid) > 0)) return { ...order, onAccount: 0 };
    const debts = await this.prismaService.credit.findMany({ where: accountDebtsWhere(order), select: { amount: true } });
    return { ...order, onAccount: sumMoney(debts.map((debt) => debt.amount)) };
  }

  async create(dto: SaveSaleOrderDto, actorId?: string) {
    await this.assertClient(dto.clientId);
    await this.assertProducts(dto.lines.map((l) => l.productId));
    const { lines, untaxed, taxTotal, total } = buildDocumentLines(dto.lines);
    const order = await this.prismaService.saleOrder.create({
      data: {
        clientId: dto.clientId,
        salespersonId: actorId || null,
        validUntil: dto.validUntil ? toDateOnly(dto.validUntil) : null,
        note: staffNote(dto.note),
        untaxed,
        taxTotal,
        total,
        lines: { create: lines },
      },
    });
    await this.log(order.id, 'CREATE', `Devis N° ${formatSaleNumber(order.number)} créé · Montant : ${formatAuditMoney(order.total)}`, actorId);
    return this.findOrThrow(order.id);
  }

  async update(id: string, dto: SaveSaleOrderDto, actorId?: string) {
    const existing = await this.findOrThrow(id);
    if (!EDITABLE_STATUSES.includes(existing.status)) {
      throw new BadRequestException('Only quotations can be edited');
    }
    await this.assertClient(dto.clientId);
    await this.assertProducts(dto.lines.map((l) => l.productId));
    const { lines, untaxed, taxTotal, total } = buildDocumentLines(dto.lines);
    await this.prismaService.$transaction([
      this.prismaService.saleOrderLine.deleteMany({ where: { saleOrderId: id } }),
      this.prismaService.saleOrder.update({
        where: { id },
        data: {
          clientId: dto.clientId,
          validUntil: dto.validUntil ? toDateOnly(dto.validUntil) : null,
          note: staffNote(dto.note),
          untaxed,
          taxTotal,
          total,
          lines: { create: lines },
        },
      }),
    ]);
    await this.log(id, 'UPDATE', `Devis N° ${formatSaleNumber(existing.number)} modifié · Montant : ${formatAuditMoney(total)}`, actorId);
    return this.findOrThrow(id);
  }

  async markSent(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (order.status !== 'DRAFT') throw new BadRequestException('Only draft quotations can be sent');
    await this.prismaService.saleOrder.update({ where: { id }, data: { status: 'SENT' } });
    await this.log(id, 'UPDATE', `Devis N° ${formatSaleNumber(order.number)} marqué comme envoyé`, actorId);
    return this.findOrThrow(id);
  }

  /** Staff gave the student their reward items: the order leaves the till's list. */
  async handOver(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (!isPointsSettledDocument(order.note)) {
      throw new BadRequestException('Only student-space rewards are handed over');
    }
    if (order.status !== 'CONFIRMED') throw new BadRequestException('This order is not active');
    if (order.handedOverAt) return order;
    const handedOver = await this.prismaService.saleOrder.updateMany({
      where: { id, status: 'CONFIRMED', handedOverAt: null },
      data: { handedOverAt: new Date() },
    });
    if (handedOver.count !== 1) throw new ConflictException('This order changed meanwhile: reload it');
    await this.log(id, 'UPDATE', `Commande vente N° ${formatSaleNumber(order.number)} remise au client (récompense)`, actorId);
    return this.findOrThrow(id);
  }

  /** The snack bar finished an order placed from the app: the student is told once to come. */
  async markReady(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (order.note !== ESPACE_BUVETTE_NOTE) {
      throw new BadRequestException('Only snack-bar orders placed from the app can be marked ready');
    }
    if (order.status !== 'CONFIRMED' || Number(order.amountPaid) >= Number(order.total)) {
      throw new BadRequestException('This order is not waiting any more');
    }
    if (order.readyAt) return order;
    // Two taps at once: only the one that sets the date tells the student.
    const marked = await this.prismaService.saleOrder.updateMany({
      where: { id, status: 'CONFIRMED', readyAt: null },
      data: { readyAt: new Date() },
    });
    if (marked.count === 1) {
      this.pushService.notifyClient(order.clientId, orderReadyPush(order));
      await this.log(id, 'UPDATE', `Commande vente N° ${formatSaleNumber(order.number)} prête`, actorId);
    }
    return this.findOrThrow(id);
  }

  async confirm(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (!EDITABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('Only quotations can be confirmed');
    }
    await this.prismaService.$transaction(async (tx) => {
      // Only the request that actually turns the quotation into an order moves the stock.
      const claimed = await tx.saleOrder.updateMany({
        where: { id, deletedAt: null, status: { in: EDITABLE_STATUSES } },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });
      if (claimed.count !== 1) throw new ConflictException('This order changed meanwhile: reload it');

      const lines = await tx.saleOrderLine.findMany({ where: { saleOrderId: id } });
      for (const line of lines) {
        if (!line.productId) continue;
        await tx.posProduct.update({
          where: { id: line.productId },
          data: { stockQty: { decrement: line.quantity } },
        });
      }
    });
    await this.log(id, 'UPDATE', `Commande vente N° ${formatSaleNumber(order.number)} confirmée · Montant : ${formatAuditMoney(order.total)}`, actorId);
    return this.findOrThrow(id);
  }

  async cancel(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (order.status === 'CANCELLED') throw new BadRequestException('Order is already cancelled');
    const isReward = isPointsSettledDocument(order.note);
    if (isReward && order.handedOverAt) {
      throw new BadRequestException('This reward was already handed over to the student');
    }
    if (order.invoices.some((inv) => inv.type === 'INVOICE' && inv.status === 'POSTED')) {
      throw new BadRequestException('This order has a posted invoice');
    }
    let undone = { pointsReturned: 0, claimReleased: false };
    let booking = null as { id: string; startAt: Date; endAt: Date; room: { name: string } } | null;
    let removed: RemovedDebt[] = [];
    await this.prismaService.$transaction(async (tx) => {
      await lockDocuments(tx, { saleOrderIds: [id] });
      // Money counted as paid may only be a debt on the account: that one is taken off, the rest is refunded first.
      const paid = !isReward && Number(order.amountPaid) > 0;
      if (paid) {
        removed = await takeOffAccount(tx, order, 'order');
        if (sumMoney([order.amountPaid, ...removed.map((debt) => -debt.amount)]) > EPSILON) {
          throw new BadRequestException('Refund the payments of this order before cancelling it');
        }
      }
      // Cancel only what was checked above: same status, still unpaid (or reward not handed over).
      const claimed = await tx.saleOrder.updateMany({
        where: {
          id,
          status: order.status,
          ...(isReward ? { handedOverAt: null } : { amountPaid: paid ? order.amountPaid : { lte: 0 } }),
        },
        data: { status: 'CANCELLED', ...(removed.length > 0 && { amountPaid: 0 }) },
      });
      if (claimed.count !== 1) throw new ConflictException('This order changed meanwhile: reload it');
      // A reward made by mistake: give the points back / re-open the attendance reward.
      if (isReward) undone = await this.studentPointsService.undoReward(tx, 'SaleOrder', id);
      if (order.status === 'CONFIRMED') {
        for (const line of order.lines) {
          if (!line.productId) continue;
          await tx.posProduct.update({
            where: { id: line.productId },
            data: { stockQty: { increment: line.quantity } },
          });
        }
      }
      await tx.invoice.updateMany({
        where: { saleOrderId: id, status: 'DRAFT' },
        data: { status: 'CANCELLED' },
      });
      // A room booked from the app is freed with its order.
      booking = await tx.reservation.findFirst({
        where: { saleOrderId: id, status: 'CONFIRMED', deletedAt: null },
        select: { id: true, startAt: true, endAt: true, room: { select: { name: true } } },
      });
      if (booking) {
        await tx.reservation.update({
          where: { id: booking.id },
          data: { status: 'CANCELLED', ...(removed.length > 0 && { isPaid: false, paidAt: null }) },
        });
      }
    });
    if (booking && booking.endAt > new Date()) {
      const when = roomOrderLine(booking.room.name, booking.startAt, booking.endAt);
      this.pushService.notifyClient(order.clientId, roomCancelledPush(booking.id, when, false));
    }
    const undoneNote = undone.pointsReturned > 0
      ? ` · ${undone.pointsReturned} pts rendus`
      : undone.claimReleased
        ? ' · récompense présence ré-ouverte'
        : '';
    for (const debt of removed) {
      await this.auditService.log({
        entityType: 'CREDIT',
        entityId: debt.id,
        action: 'DELETE',
        userId: actorId,
        summary: `Crédit supprimé avec la commande annulée : ${formatSaleNumber(order.number)} · Montant : ${formatAuditMoney(debt.amount)}`,
        metadata: { creditId: debt.id, amount: debt.amount, saleOrderId: id },
      });
    }
    await this.log(id, 'UPDATE', `Commande vente N° ${formatSaleNumber(order.number)} annulée${undoneNote}`, actorId);
    return this.findOrThrow(id);
  }

  async createInvoice(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (order.status !== 'CONFIRMED') throw new BadRequestException('Confirm the order first');
    if (order.invoices.some((inv) => inv.type === 'INVOICE' && inv.status !== 'CANCELLED')) {
      throw new BadRequestException('This order is already invoiced');
    }
    const today = todayDateOnly();
    const stampDuty = STAMP_DUTY;
    const total = round3(Number(order.total) + stampDuty);
    const prepaid = round3(Math.min(Number(order.amountPaid), total));
    const pointsSettled = isPointsSettledDocument(order.note);
    const invoice = await this.prismaService.invoice.create({
      data: {
        clientId: order.clientId,
        saleOrderId: order.id,
        invoiceDate: today,
        dueDate: today,
        note: order.note,
        untaxed: order.untaxed,
        taxTotal: order.taxTotal,
        stampDuty,
        total,
        amountPaid: prepaid,
        lines: {
          create: order.lines.map((line) => ({
            productId: line.productId,
            productName: line.productName,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discountPct: line.discountPct,
            taxRate: line.taxRate,
            subtotal: line.subtotal,
            taxAmount: line.taxAmount,
            total: line.total,
            sortOrder: line.sortOrder,
          })),
        },
        // Points are not cash — never invent a CASH payment for ESPACE_REWARD prepaid.
        ...(prepaid > 0 &&
          !pointsSettled && {
            payments: {
              create: {
                date: today,
                method: 'CASH',
                amount: prepaid,
                note: `Caisse - ${formatSaleNumber(order.number)}`,
                createdById: actorId || null,
              },
            },
          }),
      },
    });
    await this.auditService.log({
      entityType: POS_AUDIT.invoice,
      entityId: invoice.id,
      action: 'CREATE',
      userId: actorId,
      summary: `Facture brouillon créée depuis commande vente N° ${formatSaleNumber(order.number)} · Montant : ${formatAuditMoney(invoice.total)}`,
    });
    return invoice;
  }

  async remove(id: string, actorId?: string) {
    const order = await this.findOrThrow(id);
    if (order.status !== 'DRAFT' && order.status !== 'CANCELLED') {
      throw new BadRequestException('Only draft or cancelled orders can be deleted');
    }
    await this.prismaService.saleOrder.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.log(id, 'DELETE', `Commande vente N° ${formatSaleNumber(order.number)} supprimée`, actorId);
    return { id };
  }

  async getDeletedSaleOrderById(id: string) {
    const order = await this.prismaService.saleOrder.findFirst({
      where: { id, deletedAt: { not: null } },
      include: detailInclude,
    });
    if (!order) throw new NotFoundException('Deleted sale order not found');
    return order;
  }

  async listDeletedSaleOrders(pagination: PaginationData, query?: FetchSaleOrdersDto) {
    const take = pagination.perPage ?? 10;
    const page = pagination.page ?? 1;
    const skip = (page - 1) * take;

    const where: Prisma.SaleOrderWhereInput = {
      deletedAt: { not: null },
      ...(query?.status && { status: query.status }),
      ...(query?.clientId && { clientId: query.clientId }),
    };

    const [data, total] = await Promise.all([
      this.prismaService.saleOrder.findMany({
        where,
        skip,
        take,
        orderBy: { deletedAt: 'desc' },
        include: listInclude,
      }),
      this.prismaService.saleOrder.count({ where }),
    ]);

    const lastPage = Math.ceil(total / take) || 1;
    return {
      data,
      meta: {
        total,
        currentPage: page,
        perPage: take,
        lastPage,
        prev: page > 1 ? page - 1 : null,
        next: page < lastPage ? page + 1 : null,
        hasMore: page < lastPage,
      },
    };
  }

  async restoreSaleOrder(id: string, actorId?: string) {
    const existing = await this.getDeletedSaleOrderById(id);
    const restored = await this.prismaService.saleOrder.update({
      where: { id },
      data: { deletedAt: null },
      include: detailInclude,
    });
    await this.log(
      id,
      'UPDATE',
      `Commande vente / Devis N° ${formatSaleNumber(existing.number)} restauré(e)`,
      actorId,
    );
    return restored;
  }

  async hardDeleteSaleOrder(id: string, actorId?: string) {
    const existing = await this.getDeletedSaleOrderById(id);
    assertNoHistory('sale order', {
      'recorded payments': Number(existing.amountPaid) > 0 ? 1 : 0,
      'till sales': await this.prismaService.posOrderLine.count({ where: { saleOrderId: id } }),
      invoices: await this.prismaService.invoice.count({ where: { saleOrderId: id, deletedAt: null } }),
    });
    const removed = await this.prismaService.saleOrder.delete({
      where: { id },
    });
    await this.log(
      id,
      'DELETE',
      `Commande vente / Devis N° ${formatSaleNumber(existing.number)} supprimé(e) définitivement`,
      actorId,
    );
    return removed;
  }
}
