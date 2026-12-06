import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { StudentPointsService } from './student-points.service';

describe('StudentPointsService corrections', () => {
  let tx: any;
  let service: StudentPointsService;

  beforeEach(() => {
    tx = {
      studentPointLedger: { findFirst: jest.fn(), findMany: jest.fn<any>().mockResolvedValue([]), create: jest.fn() },
      posOrder: { findMany: jest.fn<any>().mockResolvedValue([]) },
      creditClient: {
        update: jest.fn(),
        findUniqueOrThrow: jest.fn<any>().mockResolvedValue({ pointsBalance: '0' }),
      },
      studentPresenceClaim: { deleteMany: jest.fn<any>().mockResolvedValue({ count: 0 }) },
    };
    service = new StudentPointsService(tx);
  });

  describe('undoReward (staff cancels a mistaken redemption)', () => {
    it('gives back exactly the points that were spent', async () => {
      tx.studentPointLedger.findFirst.mockResolvedValue({ clientId: 'c1', delta: '-85' });
      tx.creditClient.findUniqueOrThrow.mockResolvedValue({ pointsBalance: '100' });

      const result = await service.undoReward(tx, 'SaleOrder', 'order-1');

      expect(tx.creditClient.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { pointsBalance: { increment: 85 } },
      });
      expect(tx.studentPointLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          clientId: 'c1',
          delta: 85,
          balanceAfter: 100,
          reason: 'ADJUSTMENT',
          refType: 'SaleOrderCancel',
          refId: 'order-1',
        }),
      });
      expect(result.pointsReturned).toBe(85);
    });

    it('re-opens an attendance reward instead when no points were spent', async () => {
      tx.studentPointLedger.findFirst.mockResolvedValue(null);
      tx.studentPresenceClaim.deleteMany.mockResolvedValue({ count: 1 });

      const result = await service.undoReward(tx, 'Subscription', 'sub-1');

      expect(tx.studentPresenceClaim.deleteMany).toHaveBeenCalledWith({
        where: { refType: 'Subscription', refId: 'sub-1' },
      });
      expect(tx.creditClient.update).not.toHaveBeenCalled();
      expect(result).toEqual({ pointsReturned: 0, claimReleased: true });
    });
  });

  describe('reverseForRefund (refund at the till)', () => {
    it('takes back the points the refunded part earned', async () => {
      // The sale earned 50 pts (50 DT); 20 DT of it is refunded.
      tx.studentPointLedger.findFirst.mockResolvedValue({ clientId: 'c1', delta: '50' });
      tx.creditClient.findUniqueOrThrow.mockResolvedValue({ pointsBalance: '30' });

      const taken = await service.reverseForRefund(tx, { id: 'refund-1', total: -20 }, 'order-1');

      expect(taken).toBe(20);
      expect(tx.creditClient.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { pointsBalance: { decrement: 20 } },
      });
      expect(tx.studentPointLedger.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ delta: -20, refType: 'PosRefund', refId: 'refund-1' }),
      });
    });

    it('never takes back more than the sale earned', async () => {
      tx.studentPointLedger.findFirst.mockResolvedValue({ clientId: 'c1', delta: '12.5' });
      expect(await service.reverseForRefund(tx, { id: 'r', total: -40 }, 'order-1')).toBe(12.5);
    });

    it('does nothing when the sale earned no points', async () => {
      tx.studentPointLedger.findFirst.mockResolvedValue(null);
      expect(await service.reverseForRefund(tx, { id: 'r', total: -40 }, 'order-1')).toBe(0);
      expect(tx.creditClient.update).not.toHaveBeenCalled();
    });

    it('a later refund only takes the points still left from that sale', async () => {
      tx.studentPointLedger.findFirst.mockResolvedValue({ clientId: 'c1', delta: '10' });
      tx.posOrder.findMany.mockResolvedValue([{ id: 'refund-1' }]);
      tx.studentPointLedger.findMany.mockResolvedValue([{ delta: '-6' }]);

      const taken = await service.reverseForRefund(tx, { id: 'refund-2', total: -8 }, 'order-1');

      expect(taken).toBe(4);
      expect(tx.creditClient.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { pointsBalance: { decrement: 4 } },
      });
    });
  });
});
