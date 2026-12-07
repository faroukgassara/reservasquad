import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import { SalesDetailsQueryDto } from 'src/dto/pos/posReport.dto';
import { round3 } from './pos.utils';

interface SalesSlice {
  name: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  total: number;
  taxRate: number;
}

const ACOMPTE_SUFFIX = ' (acompte)';

function ticketBaseName(name: string): string {
  const trimmed = name.trim();
  return trimmed.toLowerCase().endsWith(ACOMPTE_SUFFIX)
    ? trimmed.slice(0, -ACOMPTE_SUFFIX.length).trim()
    : trimmed;
}

/** Till lines for a whole commande are named S00333, not after the products on it. */
function isSaleDocumentNumber(name: string): boolean {
  return /^s\d+$/i.test(name);
}

function netUnit(unitPrice: number, discountPct: number): number {
  return round3(unitPrice * (1 - discountPct / 100));
}

interface ReportLine {
  productName: string;
  quantity: Prisma.Decimal | number;
  unitPrice: Prisma.Decimal | number;
  discountPct: Prisma.Decimal | number;
  total: Prisma.Decimal | number;
  product: { taxRate: Prisma.Decimal | number } | null;
  subscription: {
    productName: string;
    unitPrice: Prisma.Decimal | number;
    discountPct: Prisma.Decimal | number;
    product: { taxRate: Prisma.Decimal | number } | null;
  } | null;
  saleOrder: {
    total: Prisma.Decimal | number;
    lines: Array<{
      productName: string;
      quantity: Prisma.Decimal | number;
      unitPrice: Prisma.Decimal | number;
      discountPct: Prisma.Decimal | number;
      total: Prisma.Decimal | number;
      product: { name: string; taxRate: Prisma.Decimal | number } | null;
    }>;
  } | null;
}

/** Abonnements, passes and whole commandes are ticketed S#####. Count them with the products. */
function salesSlices(line: ReportLine): SalesSlice[] {
  const paid = round3(Number(line.total));

  if (line.subscription) {
    const unitPrice = round3(Number(line.subscription.unitPrice));
    const discountPct = round3(Number(line.subscription.discountPct));
    const net = netUnit(unitPrice, discountPct);
    return [
      {
        name: line.subscription.productName,
        quantity: net !== 0 ? round3(paid / net) : round3(Number(line.quantity)),
        unitPrice,
        discountPct,
        total: paid,
        taxRate: Number(line.subscription.product?.taxRate ?? 0),
      },
    ];
  }

  const base = ticketBaseName(line.productName);
  const items = line.saleOrder?.lines ?? [];
  if (items.length > 0 && isSaleDocumentNumber(base)) {
    const orderTotal = round3(Number(line.saleOrder!.total));
    let allocated = 0;
    return items.map((item, index) => {
      const isLast = index === items.length - 1;
      const share = orderTotal !== 0 ? Number(item.total) / orderTotal : 1 / items.length;
      const total = isLast ? round3(paid - allocated) : round3(paid * share);
      allocated = round3(allocated + total);
      const unitPrice = round3(Number(item.unitPrice));
      const discountPct = round3(Number(item.discountPct));
      const net = netUnit(unitPrice, discountPct);
      return {
        name: item.product?.name ?? item.productName,
        quantity: net !== 0 ? round3(total / net) : round3(Number(item.quantity) * (orderTotal !== 0 ? paid / orderTotal : 1)),
        unitPrice,
        discountPct,
        total,
        taxRate: Number(item.product?.taxRate ?? 0),
      };
    });
  }

  return [
    {
      name: line.productName,
      quantity: round3(Number(line.quantity)),
      unitPrice: round3(Number(line.unitPrice)),
      discountPct: round3(Number(line.discountPct)),
      total: paid,
      taxRate: Number(line.product?.taxRate ?? 0),
    },
  ];
}

@Injectable()
export class PosReportService {
  constructor(private readonly prismaService: PrismaService) {}

  private async resolveRange(query: SalesDetailsQueryDto) {
    if (query.sessionId) {
      const session = await this.prismaService.posSession.findUnique({
        where: { id: query.sessionId },
        select: { id: true, number: true, openedAt: true, closedAt: true },
      });
      if (!session) throw new NotFoundException('Session not found');
      return {
        from: session.openedAt,
        to: session.closedAt ?? new Date(),
        session: { id: session.id, number: session.number },
        where: { sessionId: session.id } satisfies Prisma.PosOrderWhereInput,
      };
    }
    if (!query.from || !query.to) throw new BadRequestException('A period or a session is required');
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (to < from) throw new BadRequestException('The end date must be after the start date');
    return {
      from,
      to,
      session: null,
      where: { createdAt: { gte: from, lte: to } } satisfies Prisma.PosOrderWhereInput,
    };
  }

  async salesDetails(query: SalesDetailsQueryDto) {
    const { from, to, session, where } = await this.resolveRange(query);

    const orders = await this.prismaService.posOrder.findMany({
      where,
      select: {
        total: true,
        change: true,
        lines: {
          select: {
            productId: true,
            productName: true,
            quantity: true,
            unitPrice: true,
            discountPct: true,
            total: true,
            product: { select: { taxRate: true } },
            subscription: {
              select: {
                productName: true,
                unitPrice: true,
                discountPct: true,
                product: { select: { taxRate: true } },
              },
            },
            saleOrder: {
              select: {
                total: true,
                lines: {
                  orderBy: { sortOrder: 'asc' },
                  select: {
                    productName: true,
                    quantity: true,
                    unitPrice: true,
                    discountPct: true,
                    total: true,
                    product: { select: { name: true, taxRate: true } },
                  },
                },
              },
            },
          },
        },
        payments: { select: { method: true, amount: true } },
      },
    });

    const products = new Map<
      string,
      { name: string; quantity: number; unitPrice: number; discountPct: number; total: number }
    >();
    const payments = new Map<string, number>();
    const taxes = new Map<number, { rate: number; base: number; tax: number }>();

    for (const order of orders) {
      for (const line of order.lines) {
        for (const slice of salesSlices(line as ReportLine)) {
          const name = slice.name.trim();
          if (!name) continue;
          // Same label and price are one product, even when the lines point at different ids.
          const key = `${name.toLowerCase()}|${slice.unitPrice}|${slice.discountPct}`;
          const product = products.get(key) ?? {
            name,
            quantity: 0,
            unitPrice: slice.unitPrice,
            discountPct: slice.discountPct,
            total: 0,
          };
          product.quantity = round3(product.quantity + slice.quantity);
          product.total = round3(product.total + slice.total);
          products.set(key, product);

          const lineTotal = slice.total;
          const base = round3(lineTotal / (1 + slice.taxRate / 100));
          const tax = taxes.get(slice.taxRate) ?? { rate: slice.taxRate, base: 0, tax: 0 };
          tax.base = round3(tax.base + base);
          tax.tax = round3(tax.tax + lineTotal - base);
          taxes.set(slice.taxRate, tax);
        }
      }
      let change = Number(order.change);
      for (const payment of order.payments) {
        let amount = Number(payment.amount);
        if (payment.method === 'CASH' && change > 0) {
          const deducted = Math.min(change, amount);
          amount -= deducted;
          change -= deducted;
        }
        payments.set(payment.method, round3((payments.get(payment.method) ?? 0) + amount));
      }
    }

    return {
      from,
      to,
      session,
      ordersCount: orders.length,
      products: [...products.values()]
        .filter((product) => Math.abs(product.quantity) > 0.0005 || Math.abs(product.total) > 0.0005)
        .sort(
        (a, b) => a.name.localeCompare(b.name) || a.unitPrice - b.unitPrice || a.discountPct - b.discountPct,
      ),
      payments: [...payments.entries()].map(([method, total]) => ({ method, total })),
      taxes: [...taxes.values()].sort((a, b) => a.rate - b.rate),
      total: round3(orders.reduce((sum, order) => sum + Number(order.total), 0)),
    };
  }
}
