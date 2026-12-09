import { sumMoney } from 'src/common/utils/money';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { EPosPaymentMethod, Prisma } from 'src/generated/prisma/client';
import { ProxyPrismaModel } from 'src/common/pagination/proxy';
import { PaginationData } from 'src/common/pagination/types';
import { ClosePosSessionDto, OpenPosSessionDto, UpdatePosSettingsDto, FetchPosSessionsDto } from 'src/dto/pos/posSession.dto';
import { AuditService } from '../audit/audit.service';
import { DailyIncomeService } from '../dailyIncome/daily-income.service';
import { POS_AUDIT, round3, sumBy, tunisDateOnly } from './pos.utils';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';

const POS_SETTINGS_ID = 'default';

const userSelect = { id: true, firstName: true, lastName: true } satisfies Prisma.UserSelect;

const sessionInclude = {
  openedBy: { select: userSelect },
  closedBy: { select: userSelect },
} satisfies Prisma.PosSessionInclude;

@Injectable()
export class PosSessionService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly dailyIncomeService: DailyIncomeService,
  ) {}

  async getCurrent() {
    return this.prismaService.posSession.findFirst({
      where: { status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      include: sessionInclude,
    });
  }

  async getLastClosed() {
    return this.prismaService.posSession.findFirst({
      where: { status: 'CLOSED' },
      orderBy: { closedAt: 'desc' },
      include: sessionInclude,
    });
  }

  async getById(id: string) {
    const session = await this.prismaService.posSession.findUnique({
      where: { id },
      include: sessionInclude,
    });
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }

  async getOpenSessionOrThrow(id: string) {
    const session = await this.getById(id);
    if (session.status !== 'OPEN') throw new BadRequestException('Session is closed');
    return session;
  }

  async list(pagination: PaginationData, query: FetchPosSessionsDto = {}) {
    const proxied = ProxyPrismaModel(this.prismaService.posSession as any);
    const result = await proxied.findManyPaginated(
      {
        ...((query.from || query.to) && {
          where: {
            openedAt: {
              ...(query.from && { gte: new Date(query.from) }),
              ...(query.to && { lt: new Date(query.to) }),
            },
          },
        }),
        orderBy: [{ openedAt: query.sortOrder ?? 'desc' }],
        include: { ...sessionInclude, _count: { select: { orders: true } } },
      },
      pagination,
    );

    const [closedSessions, openSession] = await Promise.all([
      this.prismaService.posSession.findMany({
        where: { status: 'CLOSED' },
        select: { expectedCash: true, openingCash: true },
      }),
      this.prismaService.posSession.findFirst({
        where: { status: 'OPEN' },
        select: { id: true },
      }),
    ]);

    const openCashMap = new Map<string, number>();
    let openSessionCash = 0;
    if (openSession) {
      const summary = await this.getSummary(openSession.id);
      openCashMap.set(openSession.id, summary.cashPayments);
      openSessionCash = summary.cashPayments;
    }

    const totalClosedCash = closedSessions.reduce(
      (sum, s) =>
        sum +
        (s.expectedCash !== null
          ? Number(s.expectedCash) - Number(s.openingCash)
          : 0),
      0,
    );
    const totalCashCollected = round3(totalClosedCash + openSessionCash);

    const data = (result.data as any[]).map((s) => {
      const cashPayments =
        s.status === 'OPEN'
          ? (openCashMap.get(s.id) ?? 0)
          : s.expectedCash !== null
            ? round3(Number(s.expectedCash) - Number(s.openingCash))
            : 0;
      return {
        ...s,
        cashPayments,
      };
    });

    return {
      ...result,
      data,
      summary: {
        totalCashCollected,
        openSessionsCount: openSession ? 1 : 0,
      },
    };
  }

  async getSettings(): Promise<{ defaultOpeningCash: number; allowCashierOverride: boolean; syncDailyIncome: boolean }> {
    const settings = await this.prismaService.posSettings.findUnique({ where: { id: POS_SETTINGS_ID } });
    return {
      defaultOpeningCash: settings ? Number(settings.defaultOpeningCash) : 0,
      allowCashierOverride: settings?.allowCashierOverride ?? false,
      syncDailyIncome: settings?.syncDailyIncome ?? false,
    };
  }

  async updateSettings(dto: UpdatePosSettingsDto, actorId?: string) {
    const data = {
      defaultOpeningCash: round3(dto.defaultOpeningCash),
      allowCashierOverride: dto.allowCashierOverride,
      syncDailyIncome: dto.syncDailyIncome,
      updatedById: actorId || null,
    };
    await this.prismaService.posSettings.upsert({
      where: { id: POS_SETTINGS_ID },
      create: { id: POS_SETTINGS_ID, ...data },
      update: data,
    });
    await this.auditService.log({
      entityType: POS_AUDIT.settings,
      entityId: POS_SETTINGS_ID,
      action: 'UPDATE',
      userId: actorId,
      summary: `Fond de caisse fixé à ${formatAuditMoney(data.defaultOpeningCash)}${
        data.allowCashierOverride ? ' · modifiable par le caissier' : ''
      }${data.syncDailyIncome ? ' · synchronisation des revenus activée' : ' · synchronisation des revenus désactivée'}`,
      metadata: {
        defaultOpeningCash: data.defaultOpeningCash,
        allowCashierOverride: data.allowCashierOverride,
        syncDailyIncome: data.syncDailyIncome,
      },
    });
    return this.getSettings();
  }

  async open(dto: OpenPosSessionDto, actorId?: string) {
    const settings = await this.getSettings();
    const openingCash =
      settings.allowCashierOverride && dto.openingCash !== undefined ? dto.openingCash : settings.defaultOpeningCash;

    const create = this.prismaService.$transaction(async (tx) => {
      const existing = await tx.posSession.findFirst({
        where: { status: 'OPEN' },
        select: { id: true },
      });
      if (existing) throw new BadRequestException('A session is already open');
      return tx.posSession.create({
        data: { openingCash, openedById: actorId || null },
        include: sessionInclude,
      });
    });
    const session = await create.catch((error: unknown) => {
      // Lost the race to another opening: the one-open-session rule refused this one.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new BadRequestException('A session is already open');
      }
      throw error;
    });
    await this.auditService.log({
      entityType: POS_AUDIT.session,
      entityId: session.id,
      action: 'CREATE',
      userId: actorId,
      summary: `Ouverture de la session de caisse N° ${session.number} · Fond de caisse initial : ${formatAuditMoney(openingCash)}`,
      metadata: { sessionNumber: session.number, openingCash: Number(openingCash) },
    });
    return session;
  }

  async getSummary(id: string, db: Prisma.TransactionClient = this.prismaService) {
    const session = await db.posSession.findUnique({ where: { id }, include: sessionInclude });
    if (!session) throw new NotFoundException('Session not found');
    const [orders, payments] = await Promise.all([
      db.posOrder.findMany({
        where: { sessionId: id },
        select: { total: true, change: true, status: true },
      }),
      db.posPayment.groupBy({
        by: ['method'],
        where: { order: { sessionId: id } },
        _sum: { amount: true },
      }),
    ]);

    const byMethod = (method: EPosPaymentMethod) =>
      round3(Number(payments.find((p) => p.method === method)?._sum.amount ?? 0));
    const totalChange = sumBy(orders, (o) => o.change);
    const cashPayments = round3(byMethod('CASH') - totalChange);
    const openingCash = round3(Number(session.openingCash));
    const expectedCash = round3(openingCash + cashPayments);
    const bankPayments = byMethod('BANK');

    return {
      session,
      ordersCount: orders.filter((o) => o.status === 'PAID').length,
      refundsCount: orders.filter((o) => o.status === 'REFUND').length,
      ordersTotal: sumBy(orders, (o) => o.total),
      openingCash,
      cashPayments,
      bankPayments,
      clientAccountPayments: byMethod('CLIENT_ACCOUNT'),
      expectedCash,
      revenue: round3(cashPayments + bankPayments),
    };
  }

  async close(id: string, dto: ClosePosSessionDto, actorId?: string) {
    await this.getOpenSessionOrThrow(id);
    const settings = await this.getSettings();
    const shouldSyncDailyIncome = settings.syncDailyIncome;
    const closing = await this.prismaService.$transaction(async (tx) => {
      // Claim the session before adding up. This waits for sales still being saved, makes later
      // ones find no open till, and lets only one of two simultaneous closes through.
      const claimed = await tx.posSession.updateMany({
        where: { id, status: 'OPEN' },
        data: { status: 'CLOSED', closedAt: new Date(), closedById: actorId || null },
      });
      if (claimed.count !== 1) throw new BadRequestException('Session is closed');

      const { expectedCash, revenue, cashPayments } = await this.getSummary(id, tx);
      // The cashier sets the day's cash takings aside and counts what stays in the drawer, so
      // anything missing shows up on that float.
      const removedCash = Math.max(cashPayments, 0);
      const countedCash = sumMoney([dto.countedFloat, removedCash]);
      const difference = sumMoney([countedCash, -expectedCash]);
      const session = await tx.posSession.update({
        where: { id },
        data: {
          countedCash,
          removedCash,
          expectedCash,
          difference,
          closingNote: dto.note?.trim() || null,
        },
        include: sessionInclude,
      });
      const dailyIncome =
        shouldSyncDailyIncome && revenue > 0
          ? await this.dailyIncomeService.createForSession(
              tx,
              session.id,
              tunisDateOnly(session.closedAt ?? new Date()),
              revenue,
            )
          : null;
      return { session, dailyIncome, expectedCash, revenue, difference, countedCash, removedCash };
    }, { maxWait: 10000, timeout: 30000 });
    const { session, dailyIncome, expectedCash, revenue, difference, countedCash, removedCash } = closing;
    await this.auditService.log({
      entityType: POS_AUDIT.session,
      entityId: session.id,
      action: 'UPDATE',
      userId: actorId,
      summary: `Clôture de la session de caisse N° ${session.number} · Espèces comptées : ${formatAuditMoney(countedCash)} (recettes mises de côté ${formatAuditMoney(removedCash)} + fond compté ${formatAuditMoney(dto.countedFloat)}) · Espèces attendues : ${formatAuditMoney(expectedCash)} · Écart : ${formatAuditMoney(difference)} · Revenu total : ${formatAuditMoney(revenue)}`,
      metadata: {
        sessionNumber: session.number,
        countedCash,
        countedFloat: dto.countedFloat,
        removedCash,
        expectedCash,
        difference,
        revenue,
      },
    });
    if (dailyIncome) {
      await this.auditService.log({
        entityType: 'DAILY_INCOME',
        entityId: dailyIncome.id,
        action: 'CREATE',
        userId: actorId,
        summary: `Revenu journalier généré depuis la caisse N° ${session.number} · Montant : ${formatAuditMoney(revenue)}`,
        metadata: {
          posSessionId: session.id,
          sessionNumber: session.number,
          revenue,
        },
      });
    }
    return session;
  }
}
