import { describe, expect, it, jest } from '@jest/globals';
import { PosSaleOrderService } from './pos-sale-order.service';

describe('cancelling the order of a room at the till', () => {
  it('frees the room and tells the student', async () => {
    const order = { id: 'o1', number: 42, status: 'CONFIRMED', note: 'ESPACE_ROOM', amountPaid: 0, total: 30, clientId: 'c1', lines: [{ productId: null }], invoices: [] };
    const prisma = {
      $queryRaw: jest.fn(async () => []),
      invoice: { findMany: jest.fn(async () => []), updateMany: jest.fn(async () => ({ count: 0 })) },
      saleOrder: { findFirst: jest.fn(async () => order), updateMany: jest.fn(async () => ({ count: 1 })) },
      reservation: {
        findFirst: jest.fn(async () => ({
          id: 'r1', startAt: new Date('2099-12-18T13:00:00Z'), endAt: new Date('2099-12-18T15:00:00Z'), room: { name: 'Salle 1' },
        })),
        update: jest.fn(async (_: unknown) => ({})),
      },
      $transaction: jest.fn(async (run: (t: unknown) => unknown): Promise<unknown> => run(prisma)),
    };
    const push = { notifyClient: jest.fn() };
    const service = new PosSaleOrderService(prisma as never, { log: async () => undefined } as never, {} as never, push as never);
    await service.cancel('o1');
    expect(prisma.reservation.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'CANCELLED' } });
    expect(push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ body: expect.stringContaining('Salle 1, 18 déc., 14:00 à 16:00') }));
  });
});
