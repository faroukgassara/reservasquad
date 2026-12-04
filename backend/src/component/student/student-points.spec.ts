import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { pointsCostFor, pointsEarnedFor, REWARD_RETURN_RATE, toPoints } from './student-points.rules';
import { StudentPointsService } from './student-points.service';
import { maskEmail } from './student.service';

describe('student points rates', () => {
  it('earns 1 point per DT, millimes included', () => {
    expect(pointsEarnedFor(1.7)).toBe(1.7);
    expect(pointsEarnedFor(12.345)).toBe(12.345);
    expect(pointsEarnedFor(0)).toBe(0);
  });

  it('prices rewards at 1 point = 0.02 DT', () => {
    expect(pointsCostFor(1.7)).toBe(85);
    expect(pointsCostFor(4.5)).toBe(225);
    expect(pointsCostFor(0.15)).toBe(7.5);
  });

  it('returns 2% of spending as rewards', () => {
    expect(REWARD_RETURN_RATE).toBeCloseTo(0.02, 10);
    // Spend 85 DT → earn 85 pts → redeem a 1.7 DT coffee (2% of 85 DT).
    expect(pointsCostFor(1.7)).toBe(pointsEarnedFor(85));
  });

  it('reads Prisma decimals as plain numbers without float noise', () => {
    expect(toPoints({ toString: () => '6.800' })).toBe(6.8);
    expect(toPoints(null)).toBe(0);
    expect(toPoints(0.1 + 0.2)).toBe(0.3);
  });
});

describe('StudentPointsService.spendRedemption', () => {
  let db: any;
  let service: StudentPointsService;

  beforeEach(() => {
    db = {
      creditClient: {
        updateMany: jest.fn(),
        findFirst: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
      studentPointLedger: { create: jest.fn() },
    };
    service = new StudentPointsService(db);
  });

  it('deducts with one conditional update and records the balance after', async () => {
    db.creditClient.updateMany.mockResolvedValue({ count: 1 });
    db.creditClient.findUniqueOrThrow.mockResolvedValue({ pointsBalance: '13.2' });

    const result = await service.spendRedemption('client-1', 6.8, 'SaleOrder', 'order-1', db);

    expect(db.creditClient.updateMany).toHaveBeenCalledWith({
      where: { id: 'client-1', deletedAt: null, pointsBalance: { gte: 6.8 } },
      data: { pointsBalance: { decrement: 6.8 } },
    });
    expect(result).toEqual({ balanceAfter: 13.2 });
    expect(db.studentPointLedger.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ clientId: 'client-1', delta: -6.8, balanceAfter: 13.2 }),
    });
  });

  it('refuses without writing anything when the balance does not cover the cost', async () => {
    // A concurrent redemption already took the points: the conditional update matches nothing.
    db.creditClient.updateMany.mockResolvedValue({ count: 0 });
    db.creditClient.findFirst.mockResolvedValue({ id: 'client-1' });

    await expect(service.spendRedemption('client-1', 6.8, 'SaleOrder', 'order-1', db)).rejects.toThrow(
      new BadRequestException('Insufficient points'),
    );
    expect(db.studentPointLedger.create).not.toHaveBeenCalled();
  });

  it('rejects zero or negative costs', async () => {
    await expect(service.spendRedemption('client-1', 0, 'SaleOrder', 'order-1', db)).rejects.toThrow(
      BadRequestException,
    );
    expect(db.creditClient.updateMany).not.toHaveBeenCalled();
  });
});

describe('maskEmail', () => {
  it('keeps the domain and the first two letters only', () => {
    expect(maskEmail('mahmoud@gmail.com')).toBe('ma*****@gmail.com');
    expect(maskEmail('ab@x.tn')).toBe('a***@x.tn');
    expect(maskEmail('not-an-email')).toBe('***');
  });
});
