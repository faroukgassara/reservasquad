import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ERole, EStatus, EStudentPointReason, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { formatOrderNumber, formatSaleNumber, formatSubscriptionNumber, round3, tunisDateOnly } from '../pos/pos.utils';
import { toPoints } from './student-points.rules';
import { isMorningOver } from './student-pass-windows';
import { tunisDayKey, tunisMonthRange } from './tunis-time';
import { ListStudentSpaceDto } from 'src/dto/student/student-admin.dto';

const STUDENT_WHERE: Prisma.UserWhereInput = { role: ERole.STUDENT, deletedAt: null };

@Injectable()
export class StudentAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async summary() {
    const { start, end } = tunisMonthRange();
    const studentClient = { user: { is: STUDENT_WHERE } };

    const [
      accounts,
      active,
      joinedThisMonth,
      pointsSum,
      earned,
      redeemed,
      refunded,
      earnedAllTime,
      spentAllTime,
    ] = await Promise.all([
      this.prisma.user.count({ where: STUDENT_WHERE }),
      this.prisma.user.count({ where: { ...STUDENT_WHERE, status: EStatus.ACTIVE } }),
      this.prisma.user.count({ where: { ...STUDENT_WHERE, createdAt: { gte: start, lt: end } } }),
      this.prisma.creditClient.aggregate({
        where: { deletedAt: null, ...studentClient },
        _sum: { pointsBalance: true },
      }),
      this.prisma.studentPointLedger.aggregate({
        where: {
          reason: EStudentPointReason.POS_PURCHASE,
          delta: { gt: 0 },
          createdAt: { gte: start, lt: end },
          client: studentClient,
        },
        _sum: { delta: true },
      }),
      this.prisma.studentPointLedger.aggregate({
        where: {
          reason: EStudentPointReason.REDEMPTION,
          createdAt: { gte: start, lt: end },
          client: studentClient,
        },
        _sum: { delta: true },
      }),
      this.prisma.studentPointLedger.aggregate({
        where: {
          reason: EStudentPointReason.ADJUSTMENT,
          refType: 'PosRefund',
          delta: { lt: 0 },
          createdAt: { gte: start, lt: end },
          client: studentClient,
        },
        _sum: { delta: true },
      }),
      // Every point ever credited, whatever the source (purchases, referrals, wheel prizes, corrections).
      this.prisma.studentPointLedger.aggregate({
        where: { delta: { gt: 0 }, client: studentClient },
        _sum: { delta: true },
      }),
      // Every point ever spent: rewards bought and paid wheel spins.
      this.prisma.studentPointLedger.aggregate({
        where: {
          reason: { in: [EStudentPointReason.REDEMPTION, EStudentPointReason.WHEEL_SPIN] },
          delta: { lt: 0 },
          client: studentClient,
        },
        _sum: { delta: true },
      }),
    ]);

    return {
      accounts,
      active,
      inactive: accounts - active,
      joinedThisMonth,
      pointsInCirculation: toPoints(pointsSum._sum.pointsBalance),
      earnedThisMonth: toPoints(earned._sum.delta),
      earnedTotal: toPoints(earnedAllTime._sum.delta),
      spentTotal: round3(Math.abs(toPoints(spentAllTime._sum.delta))),
      spentThisMonth: round3(Math.abs(toPoints(redeemed._sum.delta))),
      refundedThisMonth: round3(Math.abs(toPoints(refunded._sum.delta))),
    };
  }

  /**
   * Most of the sort columns are sums over a student's history, so every matching account is
   * loaded and ranked here before the page is cut. Fine for a few thousand students.
   */
  async list(query: ListStudentSpaceDto) {
    const page = query.page ?? 1;
    const perPage = query.perPage ?? 10;
    // Every word has to match one of the fields, so "first last" finds the student.
    const words = query.search?.trim().split(/\s+/).filter(Boolean) ?? [];
    const sortBy = query.sortBy ?? 'createdAt';
    const direction = query.sortOrder === 'asc' ? 1 : -1;
    const { start, end } = tunisMonthRange();
    const users = await this.prisma.user.findMany({
      where: {
        ...STUDENT_WHERE,
        AND: words.map((word) => ({
          OR: [
            { firstName: { contains: word, mode: 'insensitive' as const } },
            { lastName: { contains: word, mode: 'insensitive' as const } },
            { email: { contains: word, mode: 'insensitive' as const } },
            { phone: { contains: word } },
          ],
        })),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        creditClientId: true,
        creditClient: { select: { pointsBalance: true } },
      },
    });

    const clientIds = users.map((user) => user.creditClientId).filter((id): id is string => !!id);
    const [monthlyPoints, spent, visits] = await Promise.all([
      this.netMonthlyPoints(clientIds, start, end),
      this.tillSpending(clientIds, start, end),
      this.prisma.studentPresenceDay.groupBy({
        by: ['clientId'],
        where: { clientId: { in: clientIds } },
        _count: { _all: true },
      }),
    ]);
    const visitCount = new Map(visits.map((row) => [row.clientId, row._count._all]));

    const rows = users.map((user) => {
      const clientId = user.creditClientId ?? '';
      return {
        id: user.id,
        clientId: user.creditClientId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        status: user.status,
        points: toPoints(user.creditClient?.pointsBalance),
        monthlyPoints: monthlyPoints.get(clientId) ?? 0,
        totalSpent: spent.total.get(clientId) ?? 0,
        monthlySpent: spent.month.get(clientId) ?? 0,
        visits: visitCount.get(clientId) ?? 0,
        createdAt: user.createdAt,
      };
    });

    rows.sort((a, b) => {
      let order: number;
      if (sortBy === 'firstName') {
        order = `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, 'fr');
      } else if (sortBy === 'status') {
        order = a.status.localeCompare(b.status);
      } else if (sortBy === 'createdAt') {
        order = a.createdAt.getTime() - b.createdAt.getTime();
      } else {
        order = a[sortBy] - b[sortBy];
      }
      // Ties: newest account first, then the id, so pages never overlap.
      return order * direction || b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id);
    });

    const total = rows.length;
    const lastPage = Math.ceil(total / perPage) || 1;
    return {
      data: rows.slice((page - 1) * perPage, page * perPage),
      meta: {
        total,
        currentPage: page,
        perPage,
        lastPage,
        prev: page > 1 ? page - 1 : null,
        next: page < lastPage ? page + 1 : null,
        hasMore: page < lastPage,
      },
    };
  }

  /**
   * Money each client paid at the till, refunds (negative orders) taken off. A sale's total leaves
   * out what went on the client account, so a debt counts once, when it is paid back.
   */
  private async tillSpending(clientIds: string[], from: Date, to: Date) {
    const sales = { creditClientId: { in: clientIds } };
    const [all, month] = await Promise.all([
      this.prisma.posOrder.groupBy({ by: ['creditClientId'], where: sales, _sum: { total: true } }),
      this.prisma.posOrder.groupBy({
        by: ['creditClientId'],
        where: { ...sales, createdAt: { gte: from, lt: to } },
        _sum: { total: true },
      }),
    ]);

    const toMap = (rows: typeof all) =>
      new Map(rows.map((row) => [row.creditClientId!, round3(Number(row._sum.total ?? 0))]));
    return { total: toMap(all), month: toMap(month) };
  }

  async getById(userId: string) {
    const user = await this.findStudent(userId);
    const clientId = user.creditClientId;
    const { start, end } = tunisMonthRange();
    const today = new Date(`${tunisDayKey()}T00:00:00.000Z`);

    const empty = {
      monthly: new Map<string, number>(),
      presenceDays: 0,
      presenceThisMonth: 0,
      referrals: 0,
      subscription: null as {
        productName: string;
        number: number;
        endDate: Date;
        duration: number;
        unit: string;
      } | null,
      ledger: [] as {
        id: string;
        delta: Prisma.Decimal;
        balanceAfter: Prisma.Decimal;
        reason: EStudentPointReason;
        refType: string | null;
        refId: string | null;
        note: string | null;
        createdAt: Date;
      }[],
    };

    const details = clientId
      ? await (async () => {
          const [monthly, presenceDays, presenceThisMonth, referrals, subscription, ledger] = await Promise.all([
            this.netMonthlyPoints([clientId], start, end),
            this.prisma.studentPresenceDay.count({ where: { clientId } }),
            this.prisma.studentPresenceDay.count({
              where: { clientId, day: { gte: tunisDateOnly(start), lt: tunisDateOnly(end) } },
            }),
            this.prisma.creditClient.count({ where: { referredById: clientId, deletedAt: null } }),
            this.prisma.subscription
              .findMany({
                where: { clientId, deletedAt: null, status: 'ACTIVE', startDate: { lte: today }, endDate: { gte: today } },
                orderBy: { endDate: 'desc' },
                select: { productName: true, number: true, startDate: true, endDate: true, duration: true, unit: true },
              })
              .then((passes) => passes.find((pass) => !isMorningOver(pass)) ?? null),
            this.prisma.studentPointLedger.findMany({
              where: { clientId },
              orderBy: { createdAt: 'desc' },
              take: 40,
              select: {
                id: true,
                delta: true,
                balanceAfter: true,
                reason: true,
                refType: true,
                refId: true,
                note: true,
                createdAt: true,
              },
            }),
          ]);
          return { monthly, presenceDays, presenceThisMonth, referrals, subscription, ledger };
        })()
      : empty;

    return {
      id: user.id,
      clientId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      status: user.status,
      createdAt: user.createdAt,
      points: toPoints(user.creditClient?.pointsBalance),
      monthlyPoints: clientId ? (details.monthly.get(clientId) ?? 0) : 0,
      presenceDays: details.presenceDays,
      presenceThisMonth: details.presenceThisMonth,
      referrals: details.referrals,
      subscription: details.subscription
        ? {
            name: details.subscription.productName,
            number: formatSubscriptionNumber(details.subscription.number),
            endDate: details.subscription.endDate,
            duration: details.subscription.duration,
            unit: details.subscription.unit,
          }
        : null,
      history: await this.withHistoryLabels(details.ledger),
    };
  }

  async setStatus(userId: string, status: 'ACTIVE' | 'INACTIVE', actorId?: string) {
    const user = await this.findStudent(userId);
    if (user.status === status) return this.getById(userId);

    await this.prisma.user.update({ where: { id: user.id }, data: { status } });
    await this.auditService.log({
      entityType: 'STUDENT_ESPACE',
      entityId: user.id,
      action: 'UPDATE',
      userId: actorId,
      summary: `Compte étudiant ${user.firstName} ${user.lastName} ${status === 'ACTIVE' ? 'activé' : 'désactivé'}`,
      metadata: { status },
    });
    return this.getById(userId);
  }

  async setPoints(userId: string, balance: number, note: string, actorId?: string) {
    const user = await this.findStudent(userId);
    if (!user.creditClientId) {
      throw new BadRequestException('This student has no client profile');
    }
    const next = round3(balance);
    const reason = note.trim();

    const applied = await this.prisma.$transaction(async (tx) => {
      const client = await tx.creditClient.findUniqueOrThrow({
        where: { id: user.creditClientId! },
        select: { pointsBalance: true },
      });
      const current = toPoints(client.pointsBalance);
      const delta = round3(next - current);
      if (delta === 0) return { delta: 0, balanceAfter: current };

      await tx.creditClient.update({
        where: { id: user.creditClientId! },
        data: { pointsBalance: { increment: delta } },
      });
      const updated = await tx.creditClient.findUniqueOrThrow({
        where: { id: user.creditClientId! },
        select: { pointsBalance: true },
      });
      const balanceAfter = toPoints(updated.pointsBalance);
      await tx.studentPointLedger.create({
        data: {
          clientId: user.creditClientId!,
          delta,
          balanceAfter,
          reason: EStudentPointReason.ADJUSTMENT,
          refType: 'AdminAdjustment',
          refId: randomUUID(),
          note: reason,
        },
      });
      return { delta, balanceAfter };
    });

    if (applied.delta !== 0) {
      await this.auditService.log({
        entityType: 'STUDENT_ESPACE',
        entityId: user.id,
        action: 'UPDATE',
        userId: actorId,
        summary: `Points de ${user.firstName} ${user.lastName} : ${applied.delta > 0 ? '+' : ''}${applied.delta} → ${applied.balanceAfter} · ${reason}`,
        metadata: { delta: applied.delta, balanceAfter: applied.balanceAfter, note: reason },
      });
    }
    return this.getById(userId);
  }

  private async findStudent(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, ...STUDENT_WHERE },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
        creditClientId: true,
        creditClient: { select: { pointsBalance: true } },
      },
    });
    if (!user) throw new NotFoundException('Student not found');
    return user;
  }

  /** Purchases this month, minus till refunds and admin point edits. */
  private async netMonthlyPoints(clientIds: string[], from: Date, to: Date) {
    const net = new Map<string, number>();
    if (clientIds.length === 0) return net;

    const [purchases, adjustments] = await Promise.all([
      this.prisma.studentPointLedger.groupBy({
        by: ['clientId'],
        where: {
          clientId: { in: clientIds },
          reason: EStudentPointReason.POS_PURCHASE,
          delta: { gt: 0 },
          createdAt: { gte: from, lt: to },
        },
        _sum: { delta: true },
      }),
      this.prisma.studentPointLedger.groupBy({
        by: ['clientId'],
        where: {
          clientId: { in: clientIds },
          reason: EStudentPointReason.ADJUSTMENT,
          refType: { in: ['PosRefund', 'AdminAdjustment'] },
          createdAt: { gte: from, lt: to },
        },
        _sum: { delta: true },
      }),
    ]);

    for (const row of purchases) net.set(row.clientId, toPoints(row._sum.delta));
    for (const row of adjustments) {
      net.set(row.clientId, round3((net.get(row.clientId) ?? 0) + toPoints(row._sum.delta)));
    }
    return net;
  }

  /**
   * The product, pass, or order name behind a points line. Staff boilerplate notes
   * ("points taken back") are not names; the linked document is.
   */
  private async withHistoryLabels(
    rows: {
      id: string;
      delta: Prisma.Decimal;
      balanceAfter: Prisma.Decimal;
      reason: EStudentPointReason;
      refType: string | null;
      refId: string | null;
      note: string | null;
      createdAt: Date;
    }[],
  ) {
    const posIds = new Set<string>();
    const saleIds = new Set<string>();
    const subIds = new Set<string>();
    const linked = (refType: string | null, refId: string | null) => {
      if (!refType || !refId) return;
      if (refType === 'PosOrder' || refType === 'PosRefund') posIds.add(refId);
      else if (refType === 'SaleOrder' || refType === 'SaleOrderCancel') saleIds.add(refId);
      else if (refType === 'Subscription' || refType === 'SubscriptionCancel') subIds.add(refId);
    };
    for (const row of rows) linked(row.refType, row.refId);

    const posOrders = posIds.size
      ? await this.prisma.posOrder.findMany({
          where: { id: { in: [...posIds] } },
          select: {
            id: true,
            number: true,
            lines: {
              orderBy: { id: 'asc' },
              take: 5,
              select: { productName: true, saleOrderId: true, subscriptionId: true },
            },
          },
        })
      : [];
    for (const order of posOrders) {
      for (const line of order.lines) {
        if (line.saleOrderId) saleIds.add(line.saleOrderId);
        if (line.subscriptionId) subIds.add(line.subscriptionId);
      }
    }

    const [subscriptions, saleOrders] = await Promise.all([
      subIds.size
        ? this.prisma.subscription.findMany({
            where: { id: { in: [...subIds] } },
            select: { id: true, productName: true },
          })
        : Promise.resolve([]),
      saleIds.size
        ? this.prisma.saleOrder.findMany({
            where: { id: { in: [...saleIds] } },
            select: {
              id: true,
              number: true,
              lines: { orderBy: { sortOrder: 'asc' }, take: 3, select: { productName: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    const posById = new Map(posOrders.map((order) => [order.id, order]));
    const subById = new Map(subscriptions.map((sub) => [sub.id, sub]));
    const saleById = new Map(saleOrders.map((order) => [order.id, order]));

    const namesLabel = (names: string[]) => {
      const clean = names.map((name) => name.trim()).filter(Boolean);
      if (clean.length === 0) return null;
      if (clean.length <= 2) return clean.join(', ');
      return `${clean[0]}, ${clean[1]}…`;
    };

    const saleLabel = (saleOrderId: string) => {
      const order = saleById.get(saleOrderId);
      if (!order) return null;
      return namesLabel(order.lines.map((line) => line.productName)) ?? formatSaleNumber(order.number);
    };

    const labelFor = (row: (typeof rows)[number]): string | null => {
      const refType = row.refType;
      const refId = row.refId;
      if (row.reason === EStudentPointReason.REFERRAL) return row.note?.trim() || null;
      if (refType === 'AdminAdjustment') return row.note?.trim() || null;
      if (refId && (refType === 'PosOrder' || refType === 'PosRefund')) {
        const order = posById.get(refId);
        if (!order) return null;
        const names = order.lines.map((line) => {
          if (line.saleOrderId) return saleLabel(line.saleOrderId) ?? line.productName;
          if (line.subscriptionId) return subById.get(line.subscriptionId)?.productName?.trim() || line.productName;
          return line.productName;
        });
        return namesLabel(names) ?? formatOrderNumber(order.number);
      }
      if (refId && (refType === 'SaleOrder' || refType === 'SaleOrderCancel')) return saleLabel(refId);
      if (refId && (refType === 'Subscription' || refType === 'SubscriptionCancel')) {
        return subById.get(refId)?.productName?.trim() || null;
      }
      return null;
    };

    return rows.map((row) => ({
      id: row.id,
      delta: toPoints(row.delta),
      balanceAfter: toPoints(row.balanceAfter),
      reason: row.reason,
      refType: row.refType,
      note: row.note,
      label: labelFor(row),
      createdAt: row.createdAt,
    }));
  }
}
