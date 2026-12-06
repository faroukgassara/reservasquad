import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { EStudentPointReason, Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { round3 } from 'src/component/pos/pos.utils';
import { pointsEarnedPush, referralRewardPush } from '../push/push.messages';
import { PushService } from '../push/push.service';
import { pointsEarnedFor, toPoints } from './student-points.rules';
import { REFERRAL_REWARD_POINTS } from './student-referral';

const POS_SETTINGS_ID = 'default';

type DbClient = Prisma.TransactionClient | PrismaService;

/** What a paid order gave, so the student (and their inviter) can be notified once it is saved. */
export interface PointsAward {
  clientId: string;
  orderId: string;
  points: number;
  balanceAfter: number;
  referral: ReferralAward | null;
}

export interface ReferralAward {
  referrerClientId: string;
  friendClientId: string;
  friendFirstName: string;
  points: number;
  balanceAfter: number;
}

@Injectable()
export class StudentPointsService {

  constructor(
    private readonly prisma: PrismaService,
    // Optional so unit tests can build the service with a database stub only.
    @Optional() private readonly pushService?: PushService,
  ) {}

  async getProgramStartedAt(): Promise<Date> {
    const settings = await this.prisma.posSettings.findUnique({
      where: { id: POS_SETTINGS_ID },
      select: { studentProgramStartedAt: true },
    });
    return settings?.studentProgramStartedAt ?? new Date(0);
  }

  /**
   * Award points for a paid POS order: 1 point per DT, millimes included.
   * Runs inside the order's own transaction, so the sale and its points are saved together or
   * not at all — points can no longer be lost silently after a sale went through.
   * No-op when the order has no client, is before program start, or yields 0 points.
   * A second award for the same order fails on the ledger's unique key.
   * Returns what was awarded (null when nothing was): pass it to notifyAward after the commit.
   */
  async awardPosPurchase(
    tx: Prisma.TransactionClient,
    order: {
      id: string;
      creditClientId: string | null;
      total: Prisma.Decimal | number;
      createdAt: Date;
      status: string;
    },
  ): Promise<PointsAward | null> {
    if (!order.creditClientId || order.status !== 'PAID') return null;

    const startedAt = await this.getProgramStartedAt();
    if (order.createdAt < startedAt) return null;

    const delta = pointsEarnedFor(Number(order.total));
    if (delta <= 0) return null;

    // Atomic increment: a redemption running at the same moment can't be overwritten by a stale
    // "balance + delta" write. The update locks the row until commit, so the balance read back
    // is exactly this award's result.
    const updated = await tx.creditClient.updateMany({
      where: { id: order.creditClientId, deletedAt: null },
      data: { pointsBalance: { increment: delta } },
    });
    if (updated.count !== 1) return null;
    const balanceAfter = await this.readBalance(tx, order.creditClientId);

    await tx.studentPointLedger.create({
      data: {
        clientId: order.creditClientId,
        delta,
        balanceAfter,
        reason: EStudentPointReason.POS_PURCHASE,
        refType: 'PosOrder',
        refId: order.id,
      },
    });

    const referral = await this.referralAwardFor(tx, order.creditClientId);
    return { clientId: order.creditClientId, orderId: order.id, points: delta, balanceAfter, referral };
  }

  /**
   * Phone notifications for an award, once its transaction is committed (never before: a rolled
   * back sale must not announce points). Background and best effort; see PushService.notifyClient.
   */
  notifyAward(award: PointsAward | null): void {
    if (!award || !this.pushService) return;
    this.pushService.notifyClient(award.clientId, pointsEarnedPush(award.orderId, award.points, award.balanceAfter));
    const { referral } = award;
    if (referral) {
      this.pushService.notifyClient(
        referral.referrerClientId,
        referralRewardPush(referral.friendClientId, referral.friendFirstName, referral.points, referral.balanceAfter),
      );
    }
  }

  /**
   * Referral (parrainage): the first time a referred customer earns points, the student who invited
   * them gets REFERRAL_REWARD_POINTS. Once per invited customer — the conditional update on
   * referralRewardedAt and the ledger's unique (reason, refType, refId) both guard against twice.
   * These points add to the balance only; the monthly ranking counts purchases (POS_PURCHASE).
   */
  async awardReferralIfDue(tx: Prisma.TransactionClient, friendClientId: string): Promise<boolean> {
    return (await this.referralAwardFor(tx, friendClientId)) !== null;
  }

  private async referralAwardFor(
    tx: Prisma.TransactionClient,
    friendClientId: string,
  ): Promise<ReferralAward | null> {
    const friend = await tx.creditClient.findUnique({
      where: { id: friendClientId },
      select: { firstName: true, referredById: true, referralRewardedAt: true },
    });
    if (!friend?.referredById || friend.referralRewardedAt) return null;

    const marked = await tx.creditClient.updateMany({
      where: { id: friendClientId, referralRewardedAt: null },
      data: { referralRewardedAt: new Date() },
    });
    if (marked.count !== 1) return null;

    const credited = await tx.creditClient.updateMany({
      where: { id: friend.referredById, deletedAt: null },
      data: { pointsBalance: { increment: REFERRAL_REWARD_POINTS } },
    });
    // The inviter's profile was deleted: nobody to credit, but the friend still counts as done.
    if (credited.count !== 1) return null;

    const balanceAfter = await this.readBalance(tx, friend.referredById);
    await tx.studentPointLedger.create({
      data: {
        clientId: friend.referredById,
        delta: REFERRAL_REWARD_POINTS,
        balanceAfter,
        reason: EStudentPointReason.REFERRAL,
        refType: 'CreditClient',
        refId: friendClientId,
        // Just the friend's first name: the student space adds the translated "Referral" label.
        note: friend.firstName,
      },
    });
    return {
      referrerClientId: friend.referredById,
      friendClientId,
      friendFirstName: friend.firstName,
      points: REFERRAL_REWARD_POINTS,
      balanceAfter,
    };
  }

  /** Spend points for a reward redemption (negative ledger delta). */
  async spendRedemption(
    clientId: string,
    points: number,
    refType: string,
    refId: string,
    db: DbClient = this.prisma,
  ): Promise<{ balanceAfter: number }> {
    const cost = round3(points);
    if (cost <= 0) {
      throw new BadRequestException('Invalid points amount');
    }

    // Check and deduct in one statement: two redemptions at the same moment can't both pass a
    // "balance >= cost" check made on the same old balance, and the balance can't go negative.
    const updated = await db.creditClient.updateMany({
      where: { id: clientId, deletedAt: null, pointsBalance: { gte: cost } },
      data: { pointsBalance: { decrement: cost } },
    });
    if (updated.count !== 1) {
      const exists = await db.creditClient.findFirst({
        where: { id: clientId, deletedAt: null },
        select: { id: true },
      });
      throw new BadRequestException(exists ? 'Insufficient points' : 'Client not found');
    }

    // Callers pass their transaction, so the row stays locked from the update until commit.
    const balanceAfter = await this.readBalance(db, clientId);
    await db.studentPointLedger.create({
      data: {
        clientId,
        delta: -cost,
        balanceAfter,
        reason: EStudentPointReason.REDEMPTION,
        refType,
        refId,
      },
    });

    return { balanceAfter };
  }

  /**
   * A till refund takes back the points the refunded part of the sale earned (inside the
   * refund's transaction). Points are proportional to the amount paid and a refund can't exceed
   * the sale, so the total taken back never exceeds what the sale earned. The balance may go
   * below zero if the student already spent those points; redeeming then waits until it's
   * positive again. Returns the points taken back.
   */
  async reverseForRefund(
    tx: Prisma.TransactionClient,
    refund: { id: string; total: Prisma.Decimal | number },
    originalOrderId: string,
  ): Promise<number> {
    const earned = await tx.studentPointLedger.findFirst({
      where: { reason: EStudentPointReason.POS_PURCHASE, refType: 'PosOrder', refId: originalOrderId },
    });
    // The sale earned nothing (no client, or before the programme started): nothing to take back.
    // Covers a commande, an abonnement, and a pass journalier: all of them earn on the till ticket.
    if (!earned) return 0;

    const earlierRefunds = await tx.posOrder.findMany({
      where: { refundOfId: originalOrderId, id: { not: refund.id } },
      select: { id: true },
    });
    const alreadyTaken = earlierRefunds.length
      ? await tx.studentPointLedger.findMany({
          where: {
            reason: EStudentPointReason.ADJUSTMENT,
            refType: 'PosRefund',
            refId: { in: earlierRefunds.map((row) => row.id) },
          },
          select: { delta: true },
        })
      : [];
    const taken = round3(alreadyTaken.reduce((sum, row) => sum + Math.abs(toPoints(row.delta)), 0));
    const remaining = round3(toPoints(earned.delta) - taken);
    const amount = Math.min(pointsEarnedFor(Math.abs(toPoints(refund.total))), remaining);
    if (amount <= 0) return 0;

    await tx.creditClient.update({
      where: { id: earned.clientId },
      data: { pointsBalance: { decrement: amount } },
    });
    const balanceAfter = await this.readBalance(tx, earned.clientId);
    await tx.studentPointLedger.create({
      data: {
        clientId: earned.clientId,
        delta: -amount,
        balanceAfter,
        reason: EStudentPointReason.ADJUSTMENT,
        refType: 'PosRefund',
        refId: refund.id,
        note: 'Purchase refunded — points taken back',
      },
    });
    return amount;
  }

  /**
   * Staff cancelled a reward document (sale order or pass) made by mistake. Inside the caller's
   * transaction: gives back the points spent on it, and re-opens the attendance reward it came
   * from so the student can claim it again. Safe to call for documents that were neither.
   */
  async undoReward(
    tx: Prisma.TransactionClient,
    refType: 'SaleOrder' | 'Subscription',
    refId: string,
  ): Promise<{ pointsReturned: number; claimReleased: boolean }> {
    let pointsReturned = 0;
    const spent = await tx.studentPointLedger.findFirst({
      where: { reason: EStudentPointReason.REDEMPTION, refType, refId },
    });
    if (spent) {
      const amount = round3(-toPoints(spent.delta));
      if (amount > 0) {
        await tx.creditClient.update({
          where: { id: spent.clientId },
          data: { pointsBalance: { increment: amount } },
        });
        const balanceAfter = await this.readBalance(tx, spent.clientId);
        // Unique (reason, refType, refId): the same document can only be refunded once.
        await tx.studentPointLedger.create({
          data: {
            clientId: spent.clientId,
            delta: amount,
            balanceAfter,
            reason: EStudentPointReason.ADJUSTMENT,
            refType: `${refType}Cancel`,
            refId,
            note: 'Reward cancelled by staff — points returned',
          },
        });
        pointsReturned = amount;
      }
    }

    const released = await tx.studentPresenceClaim.deleteMany({ where: { refType, refId } });
    return { pointsReturned, claimReleased: released.count > 0 };
  }

  private async readBalance(db: DbClient, clientId: string): Promise<number> {
    const row = await db.creditClient.findUniqueOrThrow({
      where: { id: clientId },
      select: { pointsBalance: true },
    });
    return toPoints(row.pointsBalance);
  }
}

/**
 * Serialises per-customer reward operations (redeem, claim) inside a transaction: the second
 * concurrent request waits here until the first commits, then sees its result in any re-check.
 */
export async function lockClientRow(tx: Prisma.TransactionClient, clientId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "CreditClient" WHERE "id" = ${clientId} FOR UPDATE`;
}
