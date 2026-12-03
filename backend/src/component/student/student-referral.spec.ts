import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { EStudentPointReason } from 'src/generated/prisma/client';
import { StudentPointsService } from './student-points.service';
import {
  attachReferral,
  canAttachReferral,
  friendDisplayName,
  generateReferralCode,
  normalizeReferralCode,
  REFERRAL_MAX_INVITES,
  REFERRAL_REWARD_POINTS,
} from './student-referral';

describe('referral codes', () => {
  it('draws 8 characters without look-alikes (0/O, 1/I/L)', () => {
    let i = 0;
    const code = generateReferralCode(() => i++);
    expect(code).toBe('ABCDEFGH');
    for (let n = 0; n < 200; n += 1) expect(generateReferralCode()).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });

  it('accepts a code from a link in any case, rejects junk', () => {
    expect(normalizeReferralCode('  k7m2qxpa ')).toBe('K7M2QXPA');
    expect(normalizeReferralCode('abc')).toBeNull();
    expect(normalizeReferralCode('K7M2-QXPA')).toBeNull();
    expect(normalizeReferralCode(undefined)).toBeNull();
  });

  it('shows friends as first name + initial', () => {
    expect(friendDisplayName('Sana', 'ben ali')).toBe('Sana B.');
    expect(friendDisplayName('Sana', ' ')).toBe('Sana');
  });
});

describe('canAttachReferral (new customers only)', () => {
  const base = {
    referrerId: 'a',
    friendId: 'b',
    friendReferredById: null,
    friendHasEarnedPoints: false,
    referrerInviteCount: 0,
  };

  it('accepts a brand-new customer', () => {
    expect(canAttachReferral(base)).toBe(true);
  });

  it('refuses self-referral, a second inviter, and customers who already earned points', () => {
    expect(canAttachReferral({ ...base, friendId: 'a' })).toBe(false);
    expect(canAttachReferral({ ...base, friendReferredById: 'c' })).toBe(false);
    expect(canAttachReferral({ ...base, friendHasEarnedPoints: true })).toBe(false);
  });

  it(`refuses when the inviter already has ${REFERRAL_MAX_INVITES} friends`, () => {
    expect(canAttachReferral({ ...base, referrerInviteCount: REFERRAL_MAX_INVITES })).toBe(false);
    expect(canAttachReferral({ ...base, referrerInviteCount: REFERRAL_MAX_INVITES - 1 })).toBe(true);
  });
});

describe('attachReferral', () => {
  let tx: any;

  beforeEach(() => {
    tx = {
      creditClient: { findFirst: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), count: jest.fn() },
      studentPointLedger: { count: jest.fn() },
    };
    tx.creditClient.findFirst.mockResolvedValue({ id: 'inviter' });
    tx.creditClient.findUnique.mockResolvedValue({ referredById: null });
    tx.studentPointLedger.count.mockResolvedValue(0);
    tx.creditClient.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    tx.creditClient.updateMany.mockResolvedValue({ count: 1 });
  });

  it('links a new customer to the inviter', async () => {
    await expect(attachReferral(tx, 'friend', 'k7m2qxpa')).resolves.toBe(true);
    expect(tx.creditClient.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { referralCode: 'K7M2QXPA', deletedAt: null } }),
    );
    expect(tx.creditClient.updateMany).toHaveBeenCalledWith({
      where: { id: 'friend', referredById: null },
      data: { referredById: 'inviter', referredAt: expect.any(Date) },
    });
  });

  it('ignores a customer who already earned points (existing customer)', async () => {
    tx.studentPointLedger.count.mockResolvedValue(3);
    await expect(attachReferral(tx, 'friend', 'K7M2QXPA')).resolves.toBe(false);
    expect(tx.creditClient.updateMany).not.toHaveBeenCalled();
  });

  it('ignores unknown or missing codes without failing sign-up', async () => {
    tx.creditClient.findFirst.mockResolvedValue(null);
    await expect(attachReferral(tx, 'friend', 'K7M2QXPA')).resolves.toBe(false);
    await expect(attachReferral(tx, 'friend', undefined)).resolves.toBe(false);
    expect(tx.creditClient.updateMany).not.toHaveBeenCalled();
  });

  it(`refuses a 4th invite when the inviter already has ${REFERRAL_MAX_INVITES}`, async () => {
    tx.creditClient.count.mockReset();
    tx.creditClient.count.mockResolvedValue(REFERRAL_MAX_INVITES);
    await expect(attachReferral(tx, 'friend', 'K7M2QXPA')).resolves.toBe(false);
    expect(tx.creditClient.updateMany).not.toHaveBeenCalled();
  });

  it('rolls back if concurrent sign-ups push the inviter over the limit', async () => {
    tx.creditClient.count.mockReset();
    tx.creditClient.count
      .mockResolvedValueOnce(REFERRAL_MAX_INVITES - 1)
      .mockResolvedValueOnce(REFERRAL_MAX_INVITES + 1);
    await expect(attachReferral(tx, 'friend', 'K7M2QXPA')).resolves.toBe(false);
    expect(tx.creditClient.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'friend', referredById: null },
      data: { referredById: 'inviter', referredAt: expect.any(Date) },
    });
    expect(tx.creditClient.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'friend', referredById: 'inviter' },
      data: { referredById: null, referredAt: null },
    });
  });
});

describe('StudentPointsService.awardReferralIfDue', () => {
  let tx: any;
  let service: StudentPointsService;

  beforeEach(() => {
    tx = {
      creditClient: { findUnique: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
      studentPointLedger: { create: jest.fn() },
    };
    tx.creditClient.findUnique.mockResolvedValue({ firstName: 'Sana', referredById: 'inviter', referralRewardedAt: null });
    tx.creditClient.updateMany.mockResolvedValue({ count: 1 });
    tx.creditClient.findUniqueOrThrow.mockResolvedValue({ pointsBalance: '25' });
    service = new StudentPointsService(tx);
  });

  it('gives the inviter 5 points on the friend’s first earned point', async () => {
    await expect(service.awardReferralIfDue(tx, 'friend')).resolves.toBe(true);
    expect(tx.creditClient.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'friend', referralRewardedAt: null },
      data: { referralRewardedAt: expect.any(Date) },
    });
    expect(tx.creditClient.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'inviter', deletedAt: null },
      data: { pointsBalance: { increment: REFERRAL_REWARD_POINTS } },
    });
    expect(tx.studentPointLedger.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        clientId: 'inviter',
        delta: 5,
        balanceAfter: 25,
        reason: EStudentPointReason.REFERRAL,
        refType: 'CreditClient',
        refId: 'friend',
      }),
    });
  });

  it('does nothing for a customer nobody invited, or already rewarded', async () => {
    tx.creditClient.findUnique.mockResolvedValue({ firstName: 'A', referredById: null, referralRewardedAt: null });
    await expect(service.awardReferralIfDue(tx, 'friend')).resolves.toBe(false);
    tx.creditClient.findUnique.mockResolvedValue({ firstName: 'A', referredById: 'inviter', referralRewardedAt: new Date() });
    await expect(service.awardReferralIfDue(tx, 'friend')).resolves.toBe(false);
    expect(tx.creditClient.updateMany).not.toHaveBeenCalled();
    expect(tx.studentPointLedger.create).not.toHaveBeenCalled();
  });

  it('rewards only once when two purchases race', async () => {
    tx.creditClient.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.awardReferralIfDue(tx, 'friend')).resolves.toBe(false);
    expect(tx.studentPointLedger.create).not.toHaveBeenCalled();
  });
});
