import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import { SalesDetailsQueryDto } from 'src/dto/pos/posReport.dto';
import { round3 } from './pos.utils';
import { soldItems } from './sold-items';

interface SoldRow {
  name: string;
  unitPrice: Prisma.Decimal;
  discountPct: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  quantity: Prisma.Decimal;
  total: Prisma.Decimal;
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
        soldWhere: Prisma.sql`item."sessionId" = ${session.id}`,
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
      soldWhere: Prisma.sql`item."soldAt" BETWEEN ${from} AND ${to}`,
    };
  }

  /** The tickets of a session or of a period, with what they sold (soldItems). */
  async salesDetails(query: SalesDetailsQueryDto) {
    const { from, to, session, where, soldWhere } = await this.resolveRange(query);
    const now = new Date();

    const [orders, items] = await Promise.all([
      this.prismaService.posOrder.findMany({
        where: { AND: [where, { createdAt: { lte: now } }] },
        select: { total: true, change: true, payments: { select: { method: true, amount: true } } },
      }),
      this.prismaService.$queryRaw<SoldRow[]>(Prisma.sql`
        SELECT item."name", item."unitPrice", item."discountPct", item."taxRate",
               SUM(item."quantity") AS "quantity", SUM(item."amount") AS "total"
        FROM ${soldItems(now)} item
        WHERE ${soldWhere}
        GROUP BY 1, 2, 3, 4`),
    ]);

    const payments = new Map<string, number>();
    for (const order of orders) {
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

    const products = new Map<
      string,
      { name: string; quantity: number; unitPrice: number; discountPct: number; total: number }
    >();
    const taxed = new Map<number, number>();
    for (const item of items) {
      const [unitPrice, discountPct, taxRate] = [item.unitPrice, item.discountPct, item.taxRate].map(Number);
      // Same label and price are one product, even when the lines point at different ids.
      const key = `${item.name.toLowerCase()}|${unitPrice}|${discountPct}`;
      const product = products.get(key) ?? { name: item.name, quantity: 0, unitPrice, discountPct, total: 0 };
      product.quantity += Number(item.quantity);
      product.total += Number(item.total);
      products.set(key, product);
      taxed.set(taxRate, (taxed.get(taxRate) ?? 0) + Number(item.total));
    }
    // Until 13 October 2026 the total of a ticket also held what the client left on the account.
    const onAccount = payments.get('CLIENT_ACCOUNT');
    if (onAccount) taxed.set(0, (taxed.get(0) ?? 0) + onAccount);

    return {
      from,
      to,
      session,
      ordersCount: orders.length,
      products: [...products.values()]
        .map((product) => ({ ...product, quantity: round3(product.quantity), total: round3(product.total) }))
        .filter((product) => product.quantity !== 0 || product.total !== 0)
        .sort(
          (a, b) => a.name.localeCompare(b.name) || a.unitPrice - b.unitPrice || a.discountPct - b.discountPct,
        ),
      payments: [...payments.entries()].map(([method, total]) => ({ method, total })),
      taxes: [...taxed.entries()]
        .sort(([a], [b]) => a - b)
        .map(([rate, total]) => {
          const base = round3(total / (1 + rate / 100));
          return { rate, base, tax: round3(total - base) };
        }),
      total: round3(orders.reduce((sum, order) => sum + Number(order.total), 0)),
    };
  }
}
