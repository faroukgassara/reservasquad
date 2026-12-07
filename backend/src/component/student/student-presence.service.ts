import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ENotificationType,
  EPresenceTrack,
  ESaleOrderStatus,
  ESubscriptionStatus,
  ESubscriptionUnit,
  Prisma,
} from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { NotificationService } from '../notification/notification.service';
import { rewardReadyPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import {
  buildDocumentLines,
  ESPACE_PRESENCE_REWARD_NOTE,
  formatSaleNumber,
  formatSubscriptionNumber,
  isNonEarningPresenceNote,
  periodEnd,
  round3,
  toDateOnly,
} from 'src/component/pos/pos.utils';
import { allocateSubscriptionNumber } from 'src/component/pos/subscription-number';
import { formatAuditMoney } from 'src/common/utils/audit-format.util';
import {
  currentStreakRun,
  stampCardPeriodKey,
  stampCardState,
  streakPeriodKey,
  streakTierClaimedInRun,
} from './student-presence.rules';
import { takeStock } from './student-stock';
import { isMorningHalfDayPass } from './student-pass-windows';
import { tunisDayKey, tunisHour, tunisMinute } from './tunis-time';

/** Demi-journée (JOUR) ends at 15:00 Africa/Tunis. */
const HALF_DAY_END_MINUTES = 15 * 60;

function tunisMinutes(at: Date): number {
  return tunisHour(at) * 60 + tunisMinute(at);
}

export type PresenceRewardKind = 'pass' | 'buvette';

export interface PresenceRewardTier {
  key: string;
  threshold: number;
  rewardKind: PresenceRewardKind;
  productId: string;
  label: string;
}

export interface PresenceRewardConfig {
  enabled: boolean;
  stampTiers: PresenceRewardTier[];
  monthlyTiers: PresenceRewardTier[];
  streakTiers: PresenceRewardTier[];
}

const SETTINGS_ID = 'default';

function monthKey(dayKey: string): string {
  return dayKey.slice(0, 7);
}

function parseTiers(value: unknown): PresenceRewardTier[] {
  if (!Array.isArray(value)) return [];
  const tiers: PresenceRewardTier[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const key = typeof row.key === 'string' ? row.key.trim() : '';
    const threshold = Number(row.threshold);
    const rewardKind = row.rewardKind === 'pass' || row.rewardKind === 'buvette' ? row.rewardKind : null;
    const productId = typeof row.productId === 'string' ? row.productId.trim() : '';
    const label = typeof row.label === 'string' ? row.label.trim() : '';
    if (!key || !rewardKind || !productId || !label || !Number.isFinite(threshold) || threshold < 1) {
      continue;
    }
    tiers.push({
      key,
      threshold: Math.floor(threshold),
      rewardKind,
      productId,
      label,
    });
  }
  return tiers.sort((a, b) => a.threshold - b.threshold);
}

function isJournalierPass(duration: number | null | undefined, unit: string | null | undefined): boolean {
  return (duration ?? 0) === 1 && unit === ESubscriptionUnit.DAY;
}

@Injectable()
export class StudentPresenceService {
  private readonly logger = new Logger(StudentPresenceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly pushService: PushService,
  ) {}

  async getSettings(): Promise<PresenceRewardConfig> {
    const row = await this.prisma.presenceRewardSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID },
      update: {},
    });
    return {
      enabled: row.enabled,
      stampTiers: parseTiers(row.stampTiers),
      monthlyTiers: parseTiers(row.monthlyTiers),
      streakTiers: parseTiers(row.streakTiers),
    };
  }

  async updateSettings(
    input: PresenceRewardConfig,
    actorId?: string,
  ): Promise<PresenceRewardConfig> {
    const stampTiers = parseTiers(input.stampTiers);
    const monthlyTiers = parseTiers(input.monthlyTiers);
    const streakTiers = parseTiers(input.streakTiers);

    const productIds = [
      ...stampTiers.map((t) => t.productId),
      ...monthlyTiers.map((t) => t.productId),
      ...streakTiers.map((t) => t.productId),
    ];
    if (productIds.length > 0) {
      const found = await this.prisma.posProduct.findMany({
        where: { id: { in: productIds }, deletedAt: null },
        select: { id: true },
      });
      const ok = new Set(found.map((p) => p.id));
      const missing = productIds.filter((id) => !ok.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(`Unknown product(s): ${missing.join(', ')}`);
      }
    }

    const keys = [...stampTiers, ...monthlyTiers, ...streakTiers].map((t) => t.key);
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('Tier keys must be unique across all tracks');
    }

    const stampJson = stampTiers as unknown as Prisma.InputJsonValue;
    const monthlyJson = monthlyTiers as unknown as Prisma.InputJsonValue;
    const streakJson = streakTiers as unknown as Prisma.InputJsonValue;

    await this.prisma.presenceRewardSettings.upsert({
      where: { id: SETTINGS_ID },
      create: {
        id: SETTINGS_ID,
        enabled: Boolean(input.enabled),
        stampTiers: stampJson,
        monthlyTiers: monthlyJson,
        streakTiers: streakJson,
        updatedById: actorId ?? null,
      },
      update: {
        enabled: Boolean(input.enabled),
        stampTiers: stampJson,
        monthlyTiers: monthlyJson,
        streakTiers: streakJson,
        updatedById: actorId ?? null,
      },
    });
    return this.getSettings();
  }

  /**
   * Record the purchase / activation day when a pass or abonnement becomes ACTIVE.
   * The day is the Tunis calendar day of activation. Reward and free passes do not earn a day.
   * A second check-in the same day is ignored.
   */
  async recordFromActivatedSubscription(subscription: {
    id: string;
    clientId: string;
    duration: number;
    unit: string;
    note: string | null;
    startDate: Date;
    activatedAt?: Date | null;
  }): Promise<void> {
    try {
      if (isNonEarningPresenceNote(subscription.note)) return;

      const day = toDateOnly(tunisDayKey(subscription.activatedAt ?? subscription.startDate ?? new Date()));
      const readyBefore = await this.readyRewards(subscription.clientId);
      await this.prisma.studentPresenceDay.create({
        data: {
          clientId: subscription.clientId,
          day,
          subscriptionId: subscription.id,
        },
      });
      await this.announceNewRewards(subscription.clientId, readyBefore);
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: string }).code : undefined;
      if (code === 'P2002') return;
      const detail = err instanceof Error ? err.stack ?? err.message : String(err);
      this.logger.error(`Failed to record presence for subscription ${subscription.id}`, detail);
    }
  }

  /**
   * Reception Digipos scan of the member-card QR (home / abonnement).
   * One présence day per Tunis calendar day; reward/free passes validate access only.
   */
  async recordReceptionCheckIn(input: {
    clientId: string;
    subscriptionId: string;
    note: string | null;
  }): Promise<{ recorded: boolean; alreadyCheckedIn: boolean; earnsPresence: boolean }> {
    const earnsPresence = !isNonEarningPresenceNote(input.note);
    if (!earnsPresence) {
      return { recorded: false, alreadyCheckedIn: false, earnsPresence: false };
    }

    const day = toDateOnly(tunisDayKey());
    try {
      const readyBefore = await this.readyRewards(input.clientId);
      await this.prisma.studentPresenceDay.create({
        data: {
          clientId: input.clientId,
          day,
          subscriptionId: input.subscriptionId,
        },
      });
      await this.announceNewRewards(input.clientId, readyBefore);
      return { recorded: true, alreadyCheckedIn: false, earnsPresence: true };
    } catch (err: unknown) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: string }).code : undefined;
      if (code === 'P2002') {
        return { recorded: false, alreadyCheckedIn: true, earnsPresence: true };
      }
      const detail = err instanceof Error ? err.stack ?? err.message : String(err);
      this.logger.error(`Failed reception check-in for subscription ${input.subscriptionId}`, detail);
      throw err;
    }
  }

  /**
   * Rewards the student could claim right now, by "TRACK:tierKey" → what they win.
   * Null when push is off (nothing to announce, so no need to compute it). Never throws.
   */
  private async readyRewards(clientId: string): Promise<Map<string, string> | null> {
    if (!this.pushService.getPublicKey()) return null;
    try {
      const summary = await this.getSummary(clientId);
      const ready = new Map<string, string>();
      const tracks = [
        ['STAMP', summary.stamp.tiers],
        ['MONTHLY', summary.monthly.tiers],
        ['STREAK', summary.streak.tiers],
      ] as const;
      for (const [track, tiers] of tracks) {
        for (const tier of tiers) {
          if (tier.claimable && !tier.claimed) ready.set(`${track}:${tier.key}`, tier.reward?.name || tier.label);
        }
      }
      return ready;
    } catch (err: unknown) {
      this.logger.warn(`Could not read ready rewards for ${clientId}: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /** The new presence day unlocked a reward: tell the student it's waiting at the till. */
  private async announceNewRewards(clientId: string, before: Map<string, string> | null): Promise<void> {
    if (!before) return;
    const after = await this.readyRewards(clientId);
    if (!after) return;
    const unlocked = [...after].filter(([key]) => !before.has(key)).map(([, label]) => label);
    if (unlocked.length > 0) this.pushService.notifyClient(clientId, rewardReadyPush(unlocked));
  }

  async getSummary(clientId: string) {
    const settings = await this.getSettings();
    const todayKey = tunisDayKey();
    const thisMonth = monthKey(todayKey);

    const rewardProductIds = [
      ...new Set(
        [...settings.stampTiers, ...settings.monthlyTiers, ...settings.streakTiers]
          .map((tier) => tier.productId)
          .filter(Boolean),
      ),
    ];

    const [days, claims, rewardProducts] = await Promise.all([
      this.prisma.studentPresenceDay.findMany({
        where: { clientId },
        select: { day: true },
        orderBy: { day: 'asc' },
      }),
      this.prisma.studentPresenceClaim.findMany({
        where: { clientId },
        select: { track: true, tierKey: true, periodKey: true, label: true, createdAt: true },
      }),
      rewardProductIds.length > 0
        ? this.prisma.posProduct.findMany({
            where: { id: { in: rewardProductIds }, deletedAt: null },
            select: {
              id: true,
              name: true,
              price: true,
              imageUrl: true,
              subscriptionDuration: true,
              subscriptionUnit: true,
            },
          })
        : Promise.resolve([]),
    ]);

    // What the student actually wins at each tier, so the espace can show the prize
    // and not only the admin's tier label.
    const rewardById = new Map(
      rewardProducts.map((product) => [
        product.id,
        {
          name: product.name,
          price: Number(product.price),
          imageUrl: product.imageUrl,
          duration: product.subscriptionDuration,
          unit: product.subscriptionUnit,
        },
      ]),
    );

    const dayKeys = days.map((row) => row.day.toISOString().slice(0, 10));
    const totalDays = dayKeys.length;
    const monthlyDays = dayKeys.filter((key) => key.startsWith(thisMonth)).length;
    const streakRun = currentStreakRun(dayKeys, todayKey);
    const currentStreak = streakRun.length;
    const streakClaims = claims.filter((c) => c.track === EPresenceTrack.STREAK);

    const claimed = (track: EPresenceTrack, tierKey: string, periodKey: string) =>
      claims.some((c) => c.track === track && c.tierKey === tierKey && c.periodKey === periodKey);

    const mapTiers = (
      track: EPresenceTrack,
      tiers: PresenceRewardTier[],
      progress: number,
      periodKey: string,
    ) =>
      tiers.map((tier) => {
        const already = claimed(track, tier.key, periodKey);
        const reached = progress >= tier.threshold;
        return {
          ...tier,
          reward: rewardById.get(tier.productId) ?? null,
          progress,
          claimed: already,
          claimable: settings.enabled && reached && !already && Boolean(tier.productId),
        };
      });

    // The stamp card starts over once full; see stampCardState for the claim rules.
    const stampCard = stampCardState(
      totalDays,
      settings.stampTiers,
      claims.filter((c) => c.track === EPresenceTrack.STAMP),
    );

    return {
      enabled: settings.enabled,
      totalDays,
      monthlyDays,
      currentStreak,
      monthKey: thisMonth,
      stamp: {
        cardSize: stampCard.cardSize,
        progressInCard: stampCard.progressInCard,
        /** 0-based number of the card shown (card 1 for the student). */
        cardIndex: stampCard.shownCard,
        tiers: mapTiers(EPresenceTrack.STAMP, settings.stampTiers, stampCard.progressInCard, '').map((tier) => {
          const state = stampCard.tiers.get(tier.key);
          return {
            ...tier,
            claimed: Boolean(state?.claimedOnShownCard),
            claimable: settings.enabled && state?.claimCard != null && Boolean(tier.productId),
            /** The card a claim of this tier would be recorded on (oldest unclaimed). */
            claimCard: state?.claimCard ?? null,
          };
        }),
      },
      monthly: {
        progress: monthlyDays,
        tiers: mapTiers(EPresenceTrack.MONTHLY, settings.monthlyTiers, monthlyDays, thisMonth),
      },
      streak: {
        progress: currentStreak,
        /** First day of the current streak; streak rewards are claimable once per streak. */
        startKey: streakRun.startKey,
        tiers: mapTiers(EPresenceTrack.STREAK, settings.streakTiers, currentStreak, '').map((tier) => {
          const alreadyClaimed = streakTierClaimedInRun(streakClaims, tier.key, streakRun);
          return {
            ...tier,
            claimable:
              settings.enabled &&
              currentStreak >= tier.threshold &&
              !alreadyClaimed &&
              Boolean(tier.productId),
            claimed: alreadyClaimed,
          };
        }),
      },
      recentClaims: claims
        .slice()
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 10)
        .map((c) => ({
          track: c.track,
          tierKey: c.tierKey,
          periodKey: c.periodKey,
          label: c.label,
          createdAt: c.createdAt,
        })),
    };
  }

  async claim(
    userId: string,
    clientId: string,
    clientName: string,
    input: { track: 'STAMP' | 'MONTHLY' | 'STREAK'; tierKey: string },
  ) {
    const settings = await this.getSettings();
    if (!settings.enabled) {
      throw new BadRequestException('Presence rewards are disabled');
    }

    const track =
      input.track === 'STAMP'
        ? EPresenceTrack.STAMP
        : input.track === 'MONTHLY'
          ? EPresenceTrack.MONTHLY
          : EPresenceTrack.STREAK;

    const tiers =
      track === EPresenceTrack.STAMP
        ? settings.stampTiers
        : track === EPresenceTrack.MONTHLY
          ? settings.monthlyTiers
          : settings.streakTiers;
    const tier = tiers.find((t) => t.key === input.tierKey);
    if (!tier) throw new NotFoundException('Reward tier not found');
    if (!tier.productId) throw new BadRequestException('This tier has no product configured');

    const summary = await this.getSummary(clientId);
    // Stamp rewards repeat card after card: the claim goes on the oldest card that earned it.
    const stampClaimCard = summary.stamp.tiers.find((t) => t.key === tier.key)?.claimCard ?? null;
    if (track === EPresenceTrack.STAMP) {
      if (stampClaimCard === null) {
        throw new BadRequestException('Not enough presence days for this reward');
      }
    } else {
      const progress = track === EPresenceTrack.MONTHLY ? summary.monthlyDays : summary.currentStreak;
      if (progress < tier.threshold) {
        throw new BadRequestException('Not enough presence days for this reward');
      }
    }

    const todayKey = tunisDayKey();
    // Streak rewards are keyed to the streak's first day: once per streak, not once per day.
    const streakKey = streakPeriodKey({ length: summary.currentStreak, startKey: summary.streak.startKey });
    if (track === EPresenceTrack.STREAK) {
      const view = summary.streak.tiers.find((t) => t.key === tier.key);
      if (!streakKey || view?.claimed) {
        throw new ConflictException('This reward was already claimed during this streak');
      }
    }
    const periodKey =
      track === EPresenceTrack.STAMP
        ? stampCardPeriodKey(stampClaimCard!)
        : track === EPresenceTrack.MONTHLY
          ? monthKey(todayKey)
          : streakKey!;

    const existing = await this.prisma.studentPresenceClaim.findUnique({
      where: {
        clientId_track_tierKey_periodKey: {
          clientId,
          track,
          tierKey: tier.key,
          periodKey,
        },
      },
    });
    if (existing) {
      throw new ConflictException('This reward was already claimed');
    }

    if (tier.rewardKind === 'pass') {
      return this.claimPassReward(userId, clientId, clientName, track, tier, periodKey);
    }
    return this.claimBuvetteReward(userId, clientId, clientName, track, tier, periodKey);
  }

  private async claimPassReward(
    userId: string,
    clientId: string,
    clientName: string,
    track: EPresenceTrack,
    tier: PresenceRewardTier,
    periodKey: string,
  ) {
    const startDate = toDateOnly(tunisDayKey());
    const product = await this.prisma.posProduct.findFirst({
      where: {
        id: tier.productId,
        deletedAt: null,
        subscriptionDuration: { not: null },
      },
    });
    if (!product) throw new BadRequestException('Pass product not available');

    const duration = product.subscriptionDuration ?? 1;
    const unit = (product.subscriptionUnit ?? ESubscriptionUnit.DAY) as ESubscriptionUnit;
    const endDate = periodEnd(startDate, duration, unit);
    const unitPrice = Number(product.price);
    const total = round3(unitPrice);

    const result = await this.prisma.$transaction(async (tx) => {
      const number = await allocateSubscriptionNumber(tx, duration, unit);
      const subscription = await tx.subscription.create({
        data: {
          ...(number !== undefined && { number }),
          status: ESubscriptionStatus.DRAFT,
          clientId,
          productId: product.id,
          productName: product.name,
          duration,
          unit,
          startDate,
          endDate,
          unitPrice,
          discountType: 'PERCENT',
          discountPct: 0,
          discountAmount: 0,
          taxRate: 0,
          subtotal: total,
          taxAmount: 0,
          total,
          amountPaid: total,
          note: ESPACE_PRESENCE_REWARD_NOTE,
          createdById: userId,
          activatedAt: null,
        },
      });

      const claim = await tx.studentPresenceClaim.create({
        data: {
          clientId,
          track,
          tierKey: tier.key,
          periodKey,
          rewardKind: 'pass',
          productId: product.id,
          label: tier.label,
          refType: 'Subscription',
          refId: subscription.id,
        },
      });

      return { subscription, claim };
    });

    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_REWARD_REDEEMED,
      title: `Récompense présence — ${clientName}`,
      body: `${tier.label} · ${result.subscription.productName} · ${formatSubscriptionNumber(result.subscription.number)}`,
      data: {
        kind: 'presence-pass',
        track,
        tierKey: tier.key,
        label: tier.label,
        subscriptionId: result.subscription.id,
        number: result.subscription.number,
        productName: result.subscription.productName,
        total,
        clientId,
        clientName,
      },
    });

    return {
      track,
      tierKey: tier.key,
      label: tier.label,
      kind: 'pass' as const,
      subscription: {
        id: result.subscription.id,
        number: result.subscription.number,
        productName: result.subscription.productName,
        status: result.subscription.status,
      },
      summary: await this.getSummary(clientId),
    };
  }

  private async claimBuvetteReward(
    userId: string,
    clientId: string,
    clientName: string,
    track: EPresenceTrack,
    tier: PresenceRewardTier,
    periodKey: string,
  ) {
    const product = await this.prisma.posProduct.findFirst({
      where: {
        id: tier.productId,
        deletedAt: null,
        subscriptionDuration: null,
      },
      select: { id: true, name: true, price: true, taxRate: true, type: true, stockQty: true },
    });
    if (!product) throw new BadRequestException('Buvette product not available');

    const quantity = 1;
    if (product.type === 'STOCKABLE' && Number(product.stockQty) + 1e-9 < quantity) {
      throw new BadRequestException('Insufficient stock');
    }
    const { lines, untaxed, taxTotal, total } = buildDocumentLines([
      {
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: Number(product.price),
        discountPct: 0,
        taxRate: Number(product.taxRate),
      },
    ]);

    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.saleOrder.create({
        data: {
          status: ESaleOrderStatus.CONFIRMED,
          clientId,
          salespersonId: userId,
          note: ESPACE_PRESENCE_REWARD_NOTE,
          untaxed,
          taxTotal,
          total,
          amountPaid: total,
          confirmedAt: new Date(),
          lines: { create: lines },
        },
        select: { id: true, number: true, status: true, total: true },
      });

      for (const line of lines) {
        if (!line.productId) continue;
        await takeStock(tx, product, Number(line.quantity));
      }

      await tx.studentPresenceClaim.create({
        data: {
          clientId,
          track,
          tierKey: tier.key,
          periodKey,
          rewardKind: 'buvette',
          productId: product.id,
          label: tier.label,
          refType: 'SaleOrder',
          refId: order.id,
        },
      });

      return { order };
    });

    await this.notificationService.notifyStaff({
      type: ENotificationType.STUDENT_REWARD_REDEEMED,
      title: `Récompense présence — ${clientName}`,
      body: `${tier.label} · ${formatSaleNumber(result.order.number)} · ${formatAuditMoney(total)}`,
      data: {
        kind: 'presence-buvette',
        track,
        tierKey: tier.key,
        label: tier.label,
        saleOrderId: result.order.id,
        number: result.order.number,
        productName: product.name,
        total,
        clientId,
        clientName,
      },
    });

    return {
      track,
      tierKey: tier.key,
      label: tier.label,
      kind: 'buvette' as const,
      order: {
        id: result.order.id,
        number: result.order.number,
        total: Number(result.order.total),
        status: result.order.status,
      },
      summary: await this.getSummary(clientId),
    };
  }

  /** People who checked in today (card scan or day pass). One row per person. */
  async listPresentToday() {
    const dayKey = tunisDayKey();
    const day = toDateOnly(dayKey);
    const rows = await this.prisma.studentPresenceDay.findMany({
      where: { day },
      orderBy: { createdAt: 'desc' },
      include: {
        client: { select: { id: true, firstName: true, lastName: true, phone: true } },
      },
    });

    const subscriptionIds = [...new Set(rows.map((row) => row.subscriptionId).filter((id): id is string => !!id))];
    const subscriptions = subscriptionIds.length
      ? await this.prisma.subscription.findMany({
          where: { id: { in: subscriptionIds } },
          select: { id: true, number: true, productName: true, duration: true, unit: true },
        })
      : [];
    const subById = new Map(subscriptions.map((sub) => [sub.id, sub]));
    const afterHalfDay = tunisMinutes(new Date()) >= HALF_DAY_END_MINUTES;

    const entries = rows.map((row) => {
      const pass = row.subscriptionId ? subById.get(row.subscriptionId) : undefined;
      const dayPass = pass ? isJournalierPass(pass.duration, pass.unit) : false;
      const halfDay = pass ? isMorningHalfDayPass(pass.productName, pass.duration, pass.unit) : false;
      const arrivedBeforeCutoff = tunisMinutes(row.createdAt) < HALF_DAY_END_MINUTES;
      const expectedToLeave = halfDay && arrivedBeforeCutoff;
      return {
        id: row.id,
        clientId: row.client.id,
        name: `${row.client.firstName} ${row.client.lastName}`.trim(),
        phone: row.client.phone,
        arrivedAt: row.createdAt,
        passName: pass?.productName ?? null,
        passNumber: pass ? formatSubscriptionNumber(pass.number) : null,
        kind: pass ? (dayPass ? 'DAY_PASS' as const : 'SUBSCRIPTION' as const) : null,
        halfDay,
        expectedToLeave,
        // After 15:00 a morning half-day is no longer a person still attending the full day.
        countsInCentre: !(afterHalfDay && halfDay),
      };
    });

    const halfDayCount = entries.filter((entry) => entry.halfDay).length;
    const expectedToLeaveCount = entries.filter((entry) => entry.expectedToLeave).length;
    const inCentre = entries.filter((entry) => entry.countsInCentre).length;

    return {
      day: dayKey,
      afterHalfDay,
      count: inCentre,
      counts: {
        inCentre,
        halfDay: halfDayCount,
        expectedToLeave: expectedToLeaveCount,
      },
      entries,
    };
  }
}
