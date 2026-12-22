import { assertNoHistory } from 'src/common/history/assert-no-history';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IEnv } from 'src/common/env/env';
import { FileUploadService } from 'src/common/common-services/file-upload.service';
import { EmailService } from 'src/common/email/email.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ENotificationType, ESubscriptionStatus, Prisma } from 'src/generated/prisma/client';
import { ProxyPrismaModel } from 'src/common/pagination/proxy';
import { PaginationData } from 'src/common/pagination/types';
import {
  FetchSubscriptionsDto,
  RenewSubscriptionDto,
  SaveSubscriptionDto,
  SubscriptionAnalyticsQueryDto,
  SubscriptionState,
} from 'src/dto/pos/posSubscription.dto';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notification/notification.service';
import { StudentPresenceService } from '../student/student-presence.service';
import { nightPassesOn, noLaterPass } from '../student/student-pass-today';
import {
  isMorningNotOpen,
  isMorningOver,
  isNightSupplement,
  MORNING_PASS_ENDED,
  MORNING_PASS_NOT_OPEN,
} from '../student/student-pass-windows';
import { StudentPointsService } from '../student/student-points.service';
import {
  addDays,
  ESPACE_PASS_CLAIM_PREFIX,
  extractMembershipCardToken,
  formatSubscriptionNumber,
  isLibraryDayPass,
  isPointsSettledDocument,
  POINTS_SETTLED_NOTES,
  parseSubscriptionNumberSearch,
  periodEnd,
  POS_AUDIT,
  round3,
  todayDateOnly,
  dateRange,
  EPSILON,
  toDateOnly,
  isReservedNote,
  staffNote,
} from './pos.utils';
import { passDebtsWhere, RemovedDebt, takeOffAccount } from './account-debts';
import { activatePasses } from './pass-status';
import { lockDocuments } from './row-locks';
import { allocateSubscriptionNumber } from './subscription-number';
import { formatAuditDate, formatAuditMoney } from 'src/common/utils/audit-format.util';
import { sumMoney } from 'src/common/utils/money';

const EXPIRING_DAYS = 7;

/** Demi-journée / journée complet — one calendar day, not a renewable abonnement. */
const TOP_SUBSCRIBERS = 10;
const TREND_MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

/** "2026-12-15" → "15/12"; "2026-12" → "Déc 2026". */
function trendLabel(key: string): string {
  const [year, month, day] = key.split('-');
  return day ? `${day}/${month}` : `${TREND_MONTHS[Number(month) - 1]} ${year}`;
}

const DAY_PASS: Prisma.SubscriptionWhereInput = { duration: 1, unit: 'DAY' };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SubscriptionCardState = 'DRAFT' | 'CANCELLED' | 'UPCOMING' | 'VALID' | 'EXPIRED';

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
  // With the photo of the client's account, for the tables that show it.
  client: { select: { ...clientSelect, user: { select: { imageUrl: true } } } },
} satisfies Prisma.SubscriptionInclude;

/** The till's current and ended lists also say whether the client renewed. */
const tillInclude = {
  ...listInclude,
  renewal: { select: { status: true } },
} satisfies Prisma.SubscriptionInclude;

const detailInclude = {
  ...listInclude,
  createdBy: { select: userSelect },
  renewedFrom: { select: { id: true, number: true } },
  renewal: { select: { id: true, number: true } },
  invoices: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, type: true, status: true, year: true, sequence: true, total: true, amountPaid: true },
  },
} satisfies Prisma.SubscriptionInclude;

function stateWhere(state: SubscriptionState): Prisma.SubscriptionWhereInput {
  const today = todayDateOnly();
  if (state === 'expired') return { status: 'ACTIVE', endDate: { lt: today } };
  if (state === 'expiring') {
    return {
      status: 'ACTIVE',
      endDate: { gte: today, lte: addDays(today, EXPIRING_DAYS) },
      NOT: DAY_PASS,
    };
  }
  return { status: 'ACTIVE', endDate: { gte: today } };
}

@Injectable()
export class PosSubscriptionService {
  private readonly logger = new Logger(PosSubscriptionService.name);
  private readonly config?: IEnv;

  constructor(
    private readonly prismaService: PrismaService,
    private readonly auditService: AuditService,
    private readonly fileUploadService: FileUploadService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    private readonly presenceService: StudentPresenceService,
    private readonly studentPointsService: StudentPointsService,
    private readonly notificationService: NotificationService,
  ) {
    this.config = this.configService.get<IEnv>('env');
  }

  private async log(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', summary: string, actorId?: string) {
    await this.auditService.log({ entityType: POS_AUDIT.subscription, entityId, action, userId: actorId, summary });
  }

  private async findOrThrow(id: string) {
    const subscription = await this.prismaService.subscription.findFirst({
      where: { id, deletedAt: null },
      include: detailInclude,
    });
    if (!subscription) throw new NotFoundException('Subscription not found');
    return subscription;
  }

  /** Validates client and product, then computes the period and amounts. */
  private async buildData(dto: SaveSubscriptionDto) {
    const client = await this.prismaService.creditClient.findFirst({
      where: { id: dto.clientId, deletedAt: null },
      select: { id: true },
    });
    if (!client) throw new BadRequestException('Client not found');
    const product = await this.prismaService.posProduct.findFirst({
      where: { id: dto.productId, deletedAt: null },
    });
    if (!product) throw new BadRequestException('Product not found');
    if (!product.subscriptionDuration || !product.subscriptionUnit) {
      throw new BadRequestException('This product has no subscription duration');
    }
    const startDate = toDateOnly(dto.startDate);
    const unitPrice = dto.unitPrice ?? Number(product.price);
    const discountType = dto.discountType ?? 'PERCENT';
    const discountPct = discountType === 'PERCENT' ? (dto.discountPct ?? 0) : 0;
    const discountAmount = discountType === 'AMOUNT' ? (dto.discountAmount ?? 0) : 0;
    if (discountAmount > unitPrice) throw new BadRequestException('The discount exceeds the price');
    const subtotal =
      discountType === 'AMOUNT' ? round3(unitPrice - discountAmount) : round3(unitPrice * (1 - discountPct / 100));
    return {
      clientId: client.id,
      productId: product.id,
      productName: product.name,
      duration: product.subscriptionDuration,
      unit: product.subscriptionUnit,
      startDate,
      endDate: periodEnd(startDate, product.subscriptionDuration, product.subscriptionUnit),
      unitPrice,
      discountType,
      discountPct,
      discountAmount,
      taxRate: 0,
      subtotal,
      taxAmount: 0,
      total: subtotal,
      note: staffNote(dto.note),
    };
  }

  async list(query: FetchSubscriptionsDto, pagination: PaginationData) {
    const search = query.search?.trim();
    const searchNumber = search ? parseSubscriptionNumberSearch(search) : undefined;
    // Payable till picker still needs 1-day passes; the Abonnements page does not.
    const excludeDayPasses = !query.payable || !!query.current || !!query.ended;
    const where: Prisma.SubscriptionWhereInput = {
      deletedAt: null,
      ...(excludeDayPasses && { NOT: DAY_PASS }),
      ...(query.status && { status: query.status }),
      ...(query.state && stateWhere(query.state)),
      ...(query.current && { ...stateWhere('running'), startDate: { lte: todayDateOnly() } }),
      ...(query.ended && stateWhere('expired')),
      ...(query.clientId && { clientId: query.clientId }),
      ...(query.payable && {
        AND: [
          {
            OR: [
              {
                status: { in: ['DRAFT', 'ACTIVE'] },
                amountPaid: { lt: this.prismaService.subscription.fields.total },
              },
              {
                // Fully points-paid (or otherwise settled) drafts awaiting staff activation.
                status: 'DRAFT',
                amountPaid: { gte: this.prismaService.subscription.fields.total },
              },
            ],
          },
          // Hide student pass requests until their QR has been scanned at the till.
          {
            OR: [{ claimToken: null }, { claimTokenUsedAt: { not: null } }],
          },
        ],
      }),
      ...(search && {
        OR: [
          ...(searchNumber !== undefined && searchNumber <= 2147483647 ? [{ number: searchNumber }] : []),
          { productName: { contains: search, mode: 'insensitive' } },
          { client: { firstName: { contains: search, mode: 'insensitive' } } },
          { client: { lastName: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };
    const range = dateRange(query.dateFrom, query.dateTo);
    if (range) where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), { startDate: range }];
    const orderBy: Prisma.SubscriptionOrderByWithRelationInput[] = query.current
      ? [{ endDate: 'asc' }, { number: 'asc' }]
      : query.ended
        ? [{ endDate: 'desc' }, { number: 'desc' }]
        : query.state === 'expiring'
          ? [{ endDate: 'asc' }]
          : query.sort === 'oldest'
            ? [{ startDate: 'asc' }, { number: 'asc' }]
            : query.sort === 'amountDesc'
              ? [{ total: 'desc' }, { number: 'desc' }]
              : query.sort === 'amountAsc'
                ? [{ total: 'asc' }, { number: 'desc' }]
                : query.sort === 'newest'
                  ? [{ startDate: 'desc' }, { number: 'desc' }]
                  : [{ number: 'desc' }];
    // The till also shows who has already renewed, so nobody is chased twice.
    const include = query.current || query.ended ? tillInclude : listInclude;
    const proxied = ProxyPrismaModel(this.prismaService.subscription as any);
    return proxied.findManyPaginated({ where, orderBy, include }, pagination);
  }

  async summary() {
    const base: Prisma.SubscriptionWhereInput = { deletedAt: null, NOT: DAY_PASS };
    const [all, running, expiring, expired] = await Promise.all([
      this.prismaService.subscription.count({ where: base }),
      this.prismaService.subscription.count({ where: { ...base, ...stateWhere('running') } }),
      this.prismaService.subscription.count({ where: { ...base, ...stateWhere('expiring') } }),
      this.prismaService.subscription.count({ where: { ...base, ...stateWhere('expired') } }),
    ]);
    return { all, running, expiring, expired };
  }

  /**
   * Redeem a student pass-request QR (HID scanner / manual paste).
   * Marks the claim token used once, then returns a payable document for the till cart.
   */
  async claimPassQr(rawInput: string) {
    const trimmed = rawInput.trim();
    const token = trimmed.startsWith(ESPACE_PASS_CLAIM_PREFIX)
      ? trimmed.slice(ESPACE_PASS_CLAIM_PREFIX.length).trim()
      : trimmed;
    if (!token || token.length < 16) {
      throw new BadRequestException('Invalid pass QR code');
    }

    const claimed = await this.prismaService.$transaction(async (tx) => {
      const subscription = await tx.subscription.findFirst({
        where: { claimToken: token, deletedAt: null },
        include: { client: { select: clientSelect } },
      });
      if (!subscription) {
        throw new NotFoundException('Unknown or invalid pass QR code');
      }
      if (subscription.claimTokenUsedAt) {
        throw new ConflictException('This pass QR code was already used');
      }
      if (
        subscription.claimTokenExpiresAt &&
        subscription.claimTokenExpiresAt.getTime() <= Date.now()
      ) {
        throw new BadRequestException('This pass QR code has expired — ask the student to refresh it');
      }
      if (subscription.status !== ESubscriptionStatus.DRAFT) {
        throw new BadRequestException('This pass request is no longer pending');
      }
      if (isMorningOver(subscription)) throw new BadRequestException(MORNING_PASS_ENDED);

      const marked = await tx.subscription.updateMany({
        where: { id: subscription.id, claimTokenUsedAt: null, claimToken: token },
        data: { claimTokenUsedAt: new Date() },
      });
      if (marked.count === 0) {
        throw new ConflictException('This pass QR code was already used');
      }

      return subscription;
    });

    const total = Number(claimed.total);
    const amountPaid = Number(claimed.amountPaid);
    const clientName = `${claimed.client.firstName} ${claimed.client.lastName}`.trim();

    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_PASS_APPLIED,
      title: `Pass scanné — ${clientName}`,
      body: `${claimed.productName} · ${formatSubscriptionNumber(claimed.number)} · ${formatAuditMoney(total)}`,
      data: {
        subscriptionId: claimed.id,
        number: claimed.number,
        productName: claimed.productName,
        clientId: claimed.clientId,
        clientName,
        total,
        kind: 'pass',
      },
    });

    return {
      id: claimed.id,
      number: formatSubscriptionNumber(claimed.number),
      label: claimed.productName,
      caption: claimed.productName,
      client: claimed.client,
      total,
      amountPaid,
      isReward: false,
    };
  }

  /**
   * Digipos scan of the home membership QR → validate access + record today's pointage.
   * Payload is the public card URL or the raw cardToken UUID.
   */
  async checkInByCardScan(rawInput: string) {
    const token = extractMembershipCardToken(rawInput);
    if (!token) {
      throw new BadRequestException('Invalid membership QR code');
    }

    const card = await this.prismaService.subscription.findFirst({
      where: { cardToken: token, deletedAt: null },
      include: { client: { select: clientSelect } },
    });
    if (!card) {
      throw new NotFoundException('Unknown membership card');
    }

    const today = todayDateOnly();
    let subscription = card;
    if (card.status === ESubscriptionStatus.ACTIVE && card.endDate >= today && isMorningOver(card)) {
      // The morning card opens nothing any more; a paid supplement does, whichever card they show.
      const nights = await this.prismaService.subscription.findMany({
        where: { clientId: card.clientId, ...nightPassesOn(today) },
        include: { client: { select: clientSelect } },
      });
      const supplement = nights.find((pass) => isNightSupplement(pass.productName));
      if (!supplement) throw new BadRequestException(MORNING_PASS_ENDED);
      subscription = supplement;
    }
    if (subscription.status !== ESubscriptionStatus.ACTIVE) {
      throw new BadRequestException('This membership is not active');
    }
    if (subscription.startDate > today) {
      throw new BadRequestException('This membership has not started yet');
    }
    if (subscription.endDate < today) {
      throw new BadRequestException('This membership has expired');
    }
    if (isMorningNotOpen(subscription)) throw new BadRequestException(MORNING_PASS_NOT_OPEN);

    const presence = await this.presenceService.recordReceptionCheckIn({
      clientId: subscription.clientId,
      subscriptionId: subscription.id,
      note: subscription.note,
    });

    return {
      subscriptionId: subscription.id,
      number: formatSubscriptionNumber(subscription.number),
      productName: subscription.productName,
      client: subscription.client,
      recorded: presence.recorded,
      alreadyCheckedIn: presence.alreadyCheckedIn,
      earnsPresence: presence.earnsPresence,
      // Whole days after today; 0 means today is the last day.
      daysLeft: Math.round((subscription.endDate.getTime() - today.getTime()) / 86_400_000),
    };
  }

  async analytics(query: SubscriptionAnalyticsQueryDto) {
    const today = todayDateOnly();
    const productId = query.productId?.trim() || undefined;

    // Counts of overall active, expiring, expired
    const activeWhere: Prisma.SubscriptionWhereInput = {
      deletedAt: null,
      status: 'ACTIVE',
      NOT: DAY_PASS,
      startDate: { lte: today },
      endDate: { gte: today },
      ...(productId && { productId }),
    };

    const expiringWhere: Prisma.SubscriptionWhereInput = {
      deletedAt: null,
      status: 'ACTIVE',
      endDate: { gte: today, lte: addDays(today, EXPIRING_DAYS) },
      NOT: DAY_PASS,
      ...(productId && { productId }),
    };

    const expiredWhere: Prisma.SubscriptionWhereInput = {
      deletedAt: null,
      status: 'ACTIVE',
      NOT: DAY_PASS,
      endDate: { lt: today },
      ...(productId && { productId }),
    };

    const period = dateRange(query.startDate, query.endDate);
    const dayKey = (date: Date) => date.toISOString().slice(0, 10);
    const chosen = Prisma.join(
      [
        Prisma.sql`s."deletedAt" IS NULL`,
        // Day passes, as in DAY_PASS.
        Prisma.sql`NOT (s."duration" = 1 AND s."unit" = 'DAY')`,
        ...(productId ? [Prisma.sql`s."productId" = ${productId}`] : []),
        ...(period?.gte ? [Prisma.sql`s."startDate" >= ${dayKey(period.gte)}::date`] : []),
        ...(period?.lte ? [Prisma.sql`s."startDate" <= ${dayKey(period.lte)}::date`] : []),
      ],
      ' AND ',
    );
    // Points redemptions are not cash — keep them out of money totals.
    const isMoney = Prisma.sql`(s."note" IS NULL OR s."note" NOT IN (${Prisma.join([...POINTS_SETTLED_NOTES])}))`;
    const revenue = Prisma.sql`COALESCE(SUM(s."total") FILTER (WHERE ${isMoney}), 0) AS "revenue"`;
    const active = Prisma.sql`COUNT(*) FILTER (
      WHERE s."status" = 'ACTIVE' AND ${dayKey(today)}::date BETWEEN s."startDate" AND s."endDate"
    )::int AS "activeCount"`;
    const bucket = query.interval === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';

    const [activeCount, expiringCount, expiredCount, [totals], plans, clients, buckets] = await Promise.all([
      this.prismaService.subscription.count({ where: activeWhere }),
      this.prismaService.subscription.count({ where: expiringWhere }),
      this.prismaService.subscription.count({ where: expiredWhere }),
      this.prismaService.$queryRaw<
        { count: number; moneyCount: number; renewals: number; cancelled: number; revenue: Prisma.Decimal; paid: Prisma.Decimal }[]
      >`
        SELECT COUNT(*)::int AS "count",
               COUNT(*) FILTER (WHERE ${isMoney})::int AS "moneyCount",
               COUNT(s."renewedFromId")::int AS "renewals",
               COUNT(*) FILTER (WHERE s."status" = 'CANCELLED')::int AS "cancelled",
               ${revenue},
               COALESCE(SUM(LEAST(s."amountPaid", s."total")) FILTER (WHERE ${isMoney} AND s."total" > 0), 0) AS "paid"
        FROM "Subscription" s
        WHERE ${chosen}`,
      // A plan keeps the name and length of its first pass in the period.
      this.prismaService.$queryRaw<
        {
          productId: string | null;
          productName: string;
          duration: number;
          unit: string;
          count: number;
          activeCount: number;
          revenue: Prisma.Decimal;
        }[]
      >`
        SELECT MAX(s."productId") AS "productId",
               (ARRAY_AGG(s."productName" ORDER BY s."startDate", s."createdAt"))[1] AS "productName",
               (ARRAY_AGG(s."duration" ORDER BY s."startDate", s."createdAt"))[1] AS "duration",
               (ARRAY_AGG(s."unit"::text ORDER BY s."startDate", s."createdAt"))[1] AS "unit",
               COUNT(*)::int AS "count",
               ${active},
               ${revenue}
        FROM "Subscription" s
        WHERE ${chosen}
        GROUP BY COALESCE(s."productId", s."productName")
        ORDER BY "revenue" DESC, MIN(s."startDate"), MIN(s."createdAt")`,
      this.prismaService.$queryRaw<
        {
          clientId: string;
          firstName: string;
          lastName: string;
          email: string | null;
          phone: string | null;
          count: number;
          activeCount: number;
          revenue: Prisma.Decimal;
          latestPlanName: string;
          latestStatus: string;
          latestEndDate: string;
        }[]
      >`
        SELECT cc."id" AS "clientId", cc."firstName", cc."lastName", cc."email", cc."phone",
               COUNT(*)::int AS "count",
               ${active},
               ${revenue},
               (ARRAY_AGG(s."productName" ORDER BY s."endDate" DESC, s."startDate", s."createdAt"))[1] AS "latestPlanName",
               (ARRAY_AGG(s."status"::text ORDER BY s."endDate" DESC, s."startDate", s."createdAt"))[1] AS "latestStatus",
               TO_CHAR(MAX(s."endDate"), 'YYYY-MM-DD') AS "latestEndDate"
        FROM "Subscription" s
        JOIN "CreditClient" cc ON cc."id" = s."clientId"
        WHERE ${chosen}
        GROUP BY cc."id"
        ORDER BY "revenue" DESC, MIN(s."startDate"), MIN(s."createdAt")
        LIMIT ${TOP_SUBSCRIBERS}`,
      this.prismaService.$queryRaw<{ date: string; count: number; renewals: number; revenue: Prisma.Decimal }[]>`
        SELECT TO_CHAR(s."startDate", ${bucket}) AS "date",
               COUNT(*)::int AS "count",
               COUNT(s."renewedFromId")::int AS "renewals",
               ${revenue}
        FROM "Subscription" s
        WHERE ${chosen}
        GROUP BY 1
        ORDER BY 1`,
    ]);

    const { count: totalSubs, moneyCount, renewals: renewalsCount, cancelled: cancelledCount } = totals;
    const totalRevenue = Number(totals.revenue);
    const totalPaid = Number(totals.paid);
    const averageValue = moneyCount > 0 ? round3(totalRevenue / moneyCount) : 0;
    const renewalRate = totalSubs > 0 ? round3((renewalsCount / totalSubs) * 100) : 0;

    const planBreakdown = plans.map(({ count, revenue, ...plan }) => ({
      ...plan,
      subscriptionsCount: count,
      revenue: round3(Number(revenue)),
      percentageOfRevenue: totalRevenue > 0 ? round3((Number(revenue) / totalRevenue) * 100) : 0,
      percentageOfCount: totalSubs > 0 ? round3((count / totalSubs) * 100) : 0,
    }));

    const topSubscribers = clients.map(({ firstName, lastName, email, phone, count, revenue, ...client }) => ({
      ...client,
      clientName: `${firstName} ${lastName}`.trim() || 'Client',
      clientEmail: email || null,
      clientPhone: phone || null,
      subscriptionsCount: count,
      totalSpent: round3(Number(revenue)),
    }));

    const trends = buckets.map(({ date, count, renewals, revenue }) => ({
      date,
      label: trendLabel(date),
      newCount: count - renewals,
      renewalsCount: renewals,
      totalCount: count,
      revenue: round3(Number(revenue)),
    }));

    return {
      timeframe: {
        startDate: query.startDate || null,
        endDate: query.endDate || null,
        productId: productId || null,
      },
      summary: {
        totalSubscriptions: totalSubs,
        activeSubscriptions: activeCount,
        expiringSubscriptions: expiringCount,
        expiredSubscriptions: expiredCount,
        cancelledSubscriptions: cancelledCount,
        totalRevenue: round3(totalRevenue),
        totalPaid: round3(totalPaid),
        averageValue,
        renewalsCount,
        renewalRate,
      },
      trends,
      planBreakdown,
      topSubscribers,
    };
  }

  async getById(id: string) {
    return this.findOrThrow(id);
  }

  /** Public member card: only what the reception needs to check, no contact or billing data. */
  async getCard(token: string) {
    const subscription = UUID_PATTERN.test(token)
      ? await this.prismaService.subscription.findFirst({
          where: { cardToken: token, deletedAt: null },
          select: {
            number: true,
            status: true,
            productName: true,
            duration: true,
            unit: true,
            startDate: true,
            endDate: true,
            client: { select: { firstName: true, lastName: true } },
          },
        })
      : null;
    if (!subscription) throw new NotFoundException('Card not found');
    const today = todayDateOnly();
    let state: SubscriptionCardState = 'VALID';
    if (subscription.status !== 'ACTIVE') state = subscription.status;
    else if (subscription.startDate > today || isMorningNotOpen(subscription)) state = 'UPCOMING';
    else if (subscription.endDate < today || isMorningOver(subscription)) state = 'EXPIRED';
    return { ...subscription, state };
  }

  async create(dto: SaveSubscriptionDto, actorId?: string) {
    const data = await this.buildData(dto);
    const number = await allocateSubscriptionNumber(this.prismaService, data.duration, data.unit);
    const subscription = await this.prismaService.subscription.create({
      data: {
        ...data,
        ...(number !== undefined && { number }),
        status: 'ACTIVE',
        activatedAt: new Date(),
        createdById: actorId || null,
      },
    });
    await this.presenceService.recordFromActivatedSubscription({
      id: subscription.id,
      clientId: subscription.clientId,
      duration: subscription.duration,
      unit: subscription.unit,
      note: subscription.note,
      startDate: subscription.startDate,
      activatedAt: subscription.activatedAt,
    });
    const dayPass = isLibraryDayPass(subscription.duration, subscription.unit);
    const kind = dayPass ? 'Pass journalier' : 'Abonnement';
    await this.log(
      subscription.id,
      'CREATE',
      `${kind} N° ${formatSubscriptionNumber(subscription.number)} créé : Produit "${subscription.productName}" · Du ${formatAuditDate(subscription.startDate)} au ${formatAuditDate(subscription.endDate)} · Montant : ${formatAuditMoney(subscription.total)}`,
      actorId,
    );
    if (!dayPass) await this.sendSubscriptionEmail(subscription, false);
    return this.findOrThrow(subscription.id);
  }

  async update(id: string, dto: SaveSubscriptionDto, actorId?: string) {
    const existing = await this.findOrThrow(id);
    if (existing.status === 'CANCELLED') throw new BadRequestException('Cancelled subscriptions cannot be edited');
    if (existing.invoices.some((inv) => inv.type === 'INVOICE' && inv.status === 'POSTED')) {
      throw new BadRequestException('This subscription has a posted invoice');
    }
    if (Number(existing.amountPaid) > 0 && !isPointsSettledDocument(existing.note)) {
      throw new BadRequestException('This subscription has payments from the register');
    }
    // The edit form sends back the note it was given, which for a tagged document is the marker itself.
    const keepsMarker = isReservedNote(existing.note) && dto.note?.trim() === existing.note;
    const data = await this.buildData(keepsMarker ? { ...dto, note: undefined } : dto);
    if (isPointsSettledDocument(existing.note)) {
      // Paid with points: the points match this product and price, so only the dates may move.
      const samePurchase =
        data.clientId === existing.clientId &&
        data.productId === existing.productId &&
        Math.abs(data.total - Number(existing.total)) < 0.0005;
      if (!samePurchase) {
        throw new BadRequestException('A reward paid with points can only change its start date');
      }
    }
    // Student-space markers decide how the document is counted; an edit must not drop them.
    if (isReservedNote(existing.note)) data.note = existing.note;
    await this.prismaService.subscription.update({ where: { id }, data });
    await this.log(id, 'UPDATE', `Updated subscription ${formatSubscriptionNumber(existing.number)}`, actorId);
    return this.findOrThrow(id);
  }

  async activate(id: string, actorId?: string) {
    const subscription = await this.findOrThrow(id);
    if (subscription.status === 'ACTIVE') return subscription;
    if (subscription.status !== 'DRAFT') {
      throw new BadRequestException('Only draft subscriptions can be activated');
    }
    const activatedAt = new Date();
    await this.prismaService.$transaction(async (tx) => {
      await lockDocuments(tx, { subscriptionIds: [id] });
      await activatePasses(tx, [id], activatedAt);
    });
    await this.presenceService.recordFromActivatedSubscription({
      id: subscription.id,
      clientId: subscription.clientId,
      duration: subscription.duration,
      unit: subscription.unit,
      note: subscription.note,
      startDate: subscription.startDate,
      activatedAt,
    });
    await this.log(id, 'UPDATE', `Activated subscription ${formatSubscriptionNumber(subscription.number)}`, actorId);
    return this.findOrThrow(id);
  }

  async cancel(id: string, actorId?: string) {
    const subscription = await this.findOrThrow(id);
    if (subscription.status === 'CANCELLED') throw new BadRequestException('Subscription is already cancelled');
    if (subscription.invoices.some((inv) => inv.type === 'INVOICE' && inv.status === 'POSTED')) {
      throw new BadRequestException('This subscription has a posted invoice');
    }
    const isReward = isPointsSettledDocument(subscription.note);
    if (isReward && subscription.status !== 'DRAFT') {
      throw new BadRequestException('This reward pass is already activated');
    }
    let undone = { pointsReturned: 0, claimReleased: false };
    let removed: RemovedDebt[] = [];
    await this.prismaService.$transaction(async (tx) => {
      await lockDocuments(tx, { subscriptionIds: [id] });
      // Money counted as paid may only be a debt on the account: that one is taken off, the rest is refunded first.
      const paid = !isReward && Number(subscription.amountPaid) > 0;
      if (paid) {
        removed = await takeOffAccount(tx, subscription, 'subscription', passDebtsWhere(subscription));
        if (sumMoney([subscription.amountPaid, ...removed.map((debt) => -debt.amount)]) > EPSILON) {
          throw new BadRequestException('This subscription has payments from the register');
        }
      }
      // A reward pass made by mistake (not activated yet): give the points back / re-open the reward.
      if (isReward) undone = await this.studentPointsService.undoReward(tx, 'Subscription', id);
      await tx.invoice.updateMany({
        where: { subscriptionId: id, status: 'DRAFT' },
        data: { status: 'CANCELLED' },
      });
      // Cancel only what was checked above: same status, nothing paid meanwhile.
      const claimed = await tx.subscription.updateMany({
        where: { id, status: subscription.status, amountPaid: subscription.amountPaid },
        data: { status: 'CANCELLED', ...(paid && { amountPaid: 0 }) },
      });
      if (claimed.count !== 1) throw new ConflictException('This subscription changed meanwhile: reload it');
    });
    for (const debt of removed) {
      await this.auditService.log({
        entityType: 'CREDIT',
        entityId: debt.id,
        action: 'DELETE',
        userId: actorId,
        summary: `Crédit supprimé avec l'abonnement annulé : ${formatSubscriptionNumber(subscription.number)} · Montant : ${formatAuditMoney(debt.amount)}`,
      });
    }
    const undoneNote = undone.pointsReturned > 0
      ? ` · ${undone.pointsReturned} pts rendus`
      : undone.claimReleased
        ? ' · récompense présence ré-ouverte'
        : '';
    await this.log(
      id,
      'UPDATE',
      `Abonnement N° ${formatSubscriptionNumber(subscription.number)} annulé : Produit "${subscription.productName}"${undoneNote}`,
      actorId,
    );
    return this.findOrThrow(id);
  }

  /** Creates the next period as an active subscription for the same client and product, from the chosen start date. */
  async renew(id: string, dto: RenewSubscriptionDto, actorId?: string) {
    const subscription = await this.findOrThrow(id);
    if (subscription.status !== 'ACTIVE') throw new BadRequestException('Only active subscriptions can be renewed');
    if (subscription.renewal) throw new BadRequestException('This subscription is already renewed');
    if (!subscription.productId) throw new BadRequestException('The subscription product no longer exists');
    const data = await this.buildData({
      clientId: subscription.clientId,
      productId: subscription.productId,
      startDate: dto.startDate,
      unitPrice: Number(subscription.unitPrice),
      discountType: subscription.discountType,
      discountPct: Number(subscription.discountPct),
      discountAmount: Number(subscription.discountAmount),
      // A renewal is a new purchase: it must not inherit a student-space marker such as
      // "paid with points", or the renewal would be left out of cash revenue.
      note: isReservedNote(subscription.note) ? null : subscription.note,
    });
    const number = await allocateSubscriptionNumber(this.prismaService, data.duration, data.unit);
    const dayPass = isLibraryDayPass(data.duration, data.unit);
    const renewal = await this.prismaService.subscription.create({
      data: {
        ...data,
        ...(number !== undefined && { number }),
        status: 'ACTIVE',
        activatedAt: new Date(),
        renewedFromId: id,
        createdById: actorId || null,
      },
    });
    await this.presenceService.recordFromActivatedSubscription({
      id: renewal.id,
      clientId: renewal.clientId,
      duration: renewal.duration,
      unit: renewal.unit,
      note: renewal.note,
      startDate: renewal.startDate,
      activatedAt: renewal.activatedAt,
    });
    const kind = dayPass ? 'Pass journalier' : 'Abonnement';
    await this.log(
      renewal.id,
      'CREATE',
      `${kind} N° ${formatSubscriptionNumber(subscription.number)} renouvelé sous le N° ${formatSubscriptionNumber(renewal.number)} : Produit "${renewal.productName}" · Du ${formatAuditDate(renewal.startDate)} au ${formatAuditDate(renewal.endDate)}`,
      actorId,
    );
    if (!dayPass) await this.sendSubscriptionEmail(renewal, true);
    return this.findOrThrow(renewal.id);
  }

  async remove(id: string, actorId?: string) {
    const subscription = await this.findOrThrow(id);
    if (subscription.invoices.some((inv) => inv.type === 'INVOICE' && inv.status === 'POSTED')) {
      throw new BadRequestException('This subscription has a posted invoice');
    }
    if (Number(subscription.amountPaid) > 0 && !isPointsSettledDocument(subscription.note)) {
      throw new BadRequestException('This subscription has payments from the register');
    }
    if (isPointsSettledDocument(subscription.note) && Number(subscription.amountPaid) > 0) {
      throw new BadRequestException('This subscription was settled with loyalty points');
    }
    await this.prismaService.subscription.update({
      where: { id },
      data: { deletedAt: new Date(), renewedFromId: null },
    });
    await this.log(id, 'DELETE', `Deleted subscription ${formatSubscriptionNumber(subscription.number)}`, actorId);
    return { id };
  }

  async getDeletedSubscriptionById(id: string) {
    const subscription = await this.prismaService.subscription.findFirst({
      where: { id, deletedAt: { not: null } },
      include: detailInclude,
    });
    if (!subscription) throw new NotFoundException('Deleted subscription not found');
    return subscription;
  }

  async listDeletedSubscriptions(pagination: PaginationData, query?: FetchSubscriptionsDto) {
    const take = pagination.perPage ?? 10;
    const page = pagination.page ?? 1;
    const skip = (page - 1) * take;

    const where: Prisma.SubscriptionWhereInput = {
      deletedAt: { not: null },
      ...(query?.status && { status: query.status }),
      ...(query?.clientId && { clientId: query.clientId }),
    };

    const [data, total] = await Promise.all([
      this.prismaService.subscription.findMany({
        where,
        skip,
        take,
        orderBy: { deletedAt: 'desc' },
        include: listInclude,
      }),
      this.prismaService.subscription.count({ where }),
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

  async restoreSubscription(id: string, actorId?: string) {
    const existing = await this.getDeletedSubscriptionById(id);
    const restored = await this.prismaService.subscription.update({
      where: { id },
      data: { deletedAt: null },
      include: detailInclude,
    });
    await this.log(
      id,
      'UPDATE',
      `Abonnement N° ${formatSubscriptionNumber(existing.number)} restauré`,
      actorId,
    );
    return restored;
  }

  async hardDeleteSubscription(id: string, actorId?: string) {
    const existing = await this.getDeletedSubscriptionById(id);
    assertNoHistory('subscription', {
      'recorded payments': Number(existing.amountPaid) > 0 ? 1 : 0,
      'till sales': await this.prismaService.posOrderLine.count({ where: { subscriptionId: id } }),
      invoices: await this.prismaService.invoice.count({ where: { subscriptionId: id, deletedAt: null } }),
    });
    const removed = await this.prismaService.subscription.delete({
      where: { id },
    });
    await this.log(
      id,
      'DELETE',
      `Abonnement N° ${formatSubscriptionNumber(existing.number)} supprimé définitivement`,
      actorId,
    );
    return removed;
  }

  /**
   * Manually sends an expiration reminder email to the client for an active/expiring subscription.
   * Throws BadRequestException if client has no valid email.
   */
  async sendManualReminder(id: string, actorId?: string) {
    const subscription = await this.findOrThrow(id);
    const client = subscription.client;
    if (!client) {
      throw new BadRequestException('Client introuvable pour cet abonnement.');
    }

    if (subscription.remindedAt) {
      throw new BadRequestException(
        `Un e-mail de rappel a déjà été envoyé pour cet abonnement le ${formatAuditDate(subscription.remindedAt)}.`,
      );
    }

    const email = client.email?.trim();
    const clientName = `${client.firstName || ''} ${client.lastName || ''}`.trim() || 'Client';

    if (!email || !email.includes('@')) {
      throw new BadRequestException(
        `Le client "${clientName}" n'a pas d'adresse e-mail valide renseignée.`,
      );
    }

    const frontUrl = (this.config?.FRONT_URL || process.env.FRONT_URL || 'http://localhost:3000').replace(/\/$/, '');
    const cardUrl = subscription.cardToken
      ? `${frontUrl}/api/public/subscription-cards/${subscription.cardToken}`
      : `${frontUrl}/caisse/subscriptions/${subscription.id}`;

    const today = todayDateOnly();
    const end = toDateOnly(subscription.endDate);
    const diffDays = Math.round((end.getTime() - today.getTime()) / 86_400_000);
    const daysLeftText =
      diffDays <= 0
        ? "Expire aujourd'hui"
        : diffDays === 1
          ? "Expire demain (dans 1 jour)"
          : `Expire dans ${diffDays} jours`;

    const html = await this.fileUploadService.renderTemplate(
      {
        clientName,
        subscriptionNumber: formatSubscriptionNumber(subscription.number),
        productName: subscription.productName,
        startDate: formatAuditDate(subscription.startDate),
        endDate: formatAuditDate(subscription.endDate),
        daysLeftText,
        cardUrl,
        frontUrl,
      },
      'subscriptionReminderClient.ejs',
    );

    const fromAddress = this.config?.SMTP_SEND || process.env.SMTP_SEND || 'coworking-space@bibliosquad.com';

    // sendMail reports a failure by returning nothing: only an accepted mail counts as sent.
    const sent = await this.emailService.sendMail({
      to: email,
      from: fromAddress,
      subject: `Rappel d'échéance : votre abonnement Biblio Squad expire bientôt (${formatSubscriptionNumber(subscription.number)})`,
      template: html,
      attachments: [this.emailService.getBiblioSquadLogoAttachment()],
    });
    if (!sent) {
      throw new ServiceUnavailableException('L’e-mail de rappel n’a pas pu être envoyé. Réessayez plus tard.');
    }

    const now = new Date();
    await this.prismaService.subscription.update({
      where: { id },
      data: { remindedAt: now },
    });

    await this.log(
      id,
      'UPDATE',
      `Rappel d'échéance envoyé à ${clientName} (${email}) pour l'abonnement N° ${formatSubscriptionNumber(subscription.number)}`,
      actorId,
    );

    return {
      success: true,
      email,
      clientName,
      subscriptionNumber: formatSubscriptionNumber(subscription.number),
      remindedAt: now,
    };
  }

  /**
   * Automatic background job: checks daily for active subscriptions expiring tomorrow (J-1).
   * Only sends the reminder email if a reminder has NOT already been sent manually or previously (remindedAt is null).
   * Includes database query with range filter, defensive condition checks (client & valid email),
   * email rendering & dispatch, database status update (remindedAt = now), and audit logging.
   */
  async processAutomaticExpirationReminders() {
    const today = todayDateOnly();
    const tomorrow = addDays(today, 1);
    const tomorrowEnd = new Date(
      Date.UTC(
        tomorrow.getUTCFullYear(),
        tomorrow.getUTCMonth(),
        tomorrow.getUTCDate(),
        23,
        59,
        59,
        999,
      ),
    );

    const targetDateStr = tomorrow.toISOString().split('T')[0];
    this.logger.log(
      `[CRON SUBSCRIPTION REMINDER] Checking active subscriptions expiring tomorrow (${targetDateStr} - J-1)...`,
    );

    // 1. Database query: ACTIVE, non-deleted subscriptions expiring tomorrow with remindedAt == null
    const expiringSubscriptions = await this.prismaService.subscription.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        remindedAt: null,
        NOT: DAY_PASS,
        endDate: {
          gte: tomorrow,
          lte: tomorrowEnd,
        },
        // Someone whose next pass is already paid has nothing to renew.
        client: noLaterPass(tomorrow),
      },
      include: {
        client: { select: clientSelect },
      },
      orderBy: {
        number: 'asc',
      },
    });

    const totalFound = expiringSubscriptions.length;
    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    const details: Array<{
      id: string;
      subscriptionNumber: string;
      clientName: string;
      email?: string;
      status: 'SENT' | 'SKIPPED' | 'FAILED';
      reason?: string;
    }> = [];

    const frontUrl = (this.config?.FRONT_URL || process.env.FRONT_URL || 'http://localhost:3000').replace(/\/$/, '');
    const fromAddress = this.config?.SMTP_SEND || process.env.SMTP_SEND || 'coworking-space@bibliosquad.com';

    for (const subscription of expiringSubscriptions) {
      const subNumber = formatSubscriptionNumber(subscription.number);
      const client = subscription.client;

      // Condition Check 1: Client must exist
      if (!client) {
        this.logger.warn(`[CRON] Subscription ${subNumber} skipped: missing client association.`);
        skippedCount++;
        details.push({
          id: subscription.id,
          subscriptionNumber: subNumber,
          clientName: 'Inconnu',
          status: 'SKIPPED',
          reason: 'Client association not found',
        });
        continue;
      }

      const clientName = `${client.firstName || ''} ${client.lastName || ''}`.trim() || 'Client';
      const email = client.email?.trim();

      // Condition Check 2: Valid email check
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        this.logger.warn(
          `[CRON] Subscription ${subNumber} for "${clientName}" skipped: invalid or missing email address (${email || 'none'}).`,
        );
        skippedCount++;
        details.push({
          id: subscription.id,
          subscriptionNumber: subNumber,
          clientName,
          email,
          status: 'SKIPPED',
          reason: 'Missing or invalid email',
        });
        continue;
      }

      // Condition Check 3: Ensure not already reminded (defensive double-check)
      if (subscription.remindedAt) {
        skippedCount++;
        details.push({
          id: subscription.id,
          subscriptionNumber: subNumber,
          clientName,
          email,
          status: 'SKIPPED',
          reason: 'Reminder already sent',
        });
        continue;
      }

      try {
        const cardUrl = subscription.cardToken
          ? `${frontUrl}/api/public/subscription-cards/${subscription.cardToken}`
          : `${frontUrl}/caisse/subscriptions/${subscription.id}`;

        const html = await this.fileUploadService.renderTemplate(
          {
            clientName,
            subscriptionNumber: subNumber,
            productName: subscription.productName,
            startDate: formatAuditDate(subscription.startDate),
            endDate: formatAuditDate(subscription.endDate),
            daysLeftText: 'Expire demain (dans 1 jour)',
            cardUrl,
            frontUrl,
          },
          'subscriptionReminderClient.ejs',
        );

        const sent = await this.emailService.sendMail({
          to: email,
          from: fromAddress,
          subject: `Rappel d'échéance : votre abonnement Biblio Squad expire demain (${subNumber})`,
          template: html,
          attachments: [this.emailService.getBiblioSquadLogoAttachment()],
        });
        // Not accepted: leave remindedAt empty so a later run tries again.
        if (!sent) throw new Error('The mail server did not accept the message');

        // Update database: set remindedAt timestamp
        const now = new Date();
        await this.prismaService.subscription.update({
          where: { id: subscription.id },
          data: { remindedAt: now },
        });

        // Audit trail logging
        await this.log(
          subscription.id,
          'UPDATE',
          `[AUTOMATIQUE] Rappel J-1 envoyé avec succès à ${clientName} (${email}) pour l'abonnement N° ${subNumber}`,
        );

        sentCount++;
        details.push({
          id: subscription.id,
          subscriptionNumber: subNumber,
          clientName,
          email,
          status: 'SENT',
        });

        this.logger.log(`[CRON] Reminder sent to ${clientName} (${email}) for subscription ${subNumber}.`);
      } catch (err: unknown) {
        failedCount++;
        const errMsg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `[CRON] Failed to send reminder email for subscription ${subNumber} (${email}): ${errMsg}`,
        );
        details.push({
          id: subscription.id,
          subscriptionNumber: subNumber,
          clientName,
          email,
          status: 'FAILED',
          reason: errMsg,
        });
      }
    }

    this.logger.log(
      `[CRON SUBSCRIPTION REMINDER] Completed: ${totalFound} eligible subscription(s), ${sentCount} sent, ${skippedCount} skipped, ${failedCount} failed.`,
    );

    return {
      executionDate: new Date(),
      targetDate: tomorrow,
      totalFound,
      sentCount,
      skippedCount,
      failedCount,
      details,
    };
  }

  /**
   * Sends confirmation / renewal email to client if valid email is present.
   * If client has no email, logs warning and proceeds without error.
   * Never throws or blocks subscription lifecycle.
   */
  private async sendSubscriptionEmail(
    subscription: {
      id: string;
      number: number;
      cardToken?: string | null;
      productName: string;
      duration: number;
      unit: string;
      startDate: Date;
      endDate: Date;
      total: any;
      clientId: string;
    },
    isRenewal = false,
  ): Promise<void> {
    try {
      const client = await this.prismaService.creditClient.findFirst({
        where: { id: subscription.clientId, deletedAt: null },
        select: { id: true, firstName: true, lastName: true, email: true },
      });

      if (!client) {
        this.logger.warn(
          `Impossible d'envoyer l'e-mail d'abonnement : client ID "${subscription.clientId}" introuvable.`,
        );
        return;
      }

      const email = client.email?.trim();
      const clientName = `${client.firstName || ''} ${client.lastName || ''}`.trim() || 'Client';

      if (!email || !email.includes('@')) {
        this.logger.warn(
          `Abonnement N° ${formatSubscriptionNumber(subscription.number)} (${isRenewal ? 'renouvellement' : 'création'}) : le client "${clientName}" n'a pas d'adresse e-mail valide renseignée. Envoi de l'e-mail ignoré.`,
        );
        return;
      }

      const frontUrl = (this.config?.FRONT_URL || process.env.FRONT_URL || 'http://localhost:3000').replace(/\/$/, '');
      const cardUrl = subscription.cardToken
        ? `${frontUrl}/api/public/subscription-cards/${subscription.cardToken}`
        : `${frontUrl}/caisse/subscriptions/${subscription.id}`;

      const unitMap: Record<string, string> = {
        DAY: 'Jour(s)',
        WEEK: 'Semaine(s)',
        MONTH: 'Mois',
        YEAR: 'An(s)',
      };
      const durationText = `${subscription.duration} ${unitMap[subscription.unit] || subscription.unit}`;

      const html = await this.fileUploadService.renderTemplate(
        {
          isRenewal,
          clientName,
          subscriptionNumber: formatSubscriptionNumber(subscription.number),
          productName: subscription.productName,
          durationText,
          startDate: formatAuditDate(subscription.startDate),
          endDate: formatAuditDate(subscription.endDate),
          total: Number(subscription.total).toFixed(3),
          cardUrl,
          frontUrl,
        },
        'subscriptionConfirmationClient.ejs',
      );

      const subject = isRenewal
        ? `Renouvellement de votre abonnement — Biblio Squad (${formatSubscriptionNumber(subscription.number)})`
        : `Confirmation de votre abonnement — Biblio Squad (${formatSubscriptionNumber(subscription.number)})`;

      const fromAddress = this.config?.SMTP_SEND || process.env.SMTP_SEND || 'coworking-space@bibliosquad.com';

      const sent = await this.emailService.sendMail({
        to: email,
        from: fromAddress,
        subject,
        template: html,
        attachments: [this.emailService.getBiblioSquadLogoAttachment()],
      });
      if (!sent) throw new Error('The mail server did not accept the message');

      this.logger.log(
        `E-mail de ${isRenewal ? 'renouvellement' : 'confirmation'} d'abonnement N° ${formatSubscriptionNumber(subscription.number)} envoyé avec succès à ${email}.`,
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `Erreur lors de l'envoi de l'e-mail d'abonnement N° ${formatSubscriptionNumber(subscription.number)} pour le client (${subscription.clientId}) : ${msg}`,
      );
    }
  }
}
