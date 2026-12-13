import { describe, expect, it, jest } from '@jest/globals';
import { PosSaleOrderService } from './pos-sale-order.service';

function setup(overrides: Record<string, unknown> = {}) {
  const order: Record<string, any> = {
    id: 'o1',
    number: 42,
    clientId: 'c1',
    note: 'ESPACE_BUVETTE',
    status: 'CONFIRMED',
    total: 6,
    amountPaid: 0,
    readyAt: null,
    invoices: [],
    lines: [],
    ...overrides,
  };
  const prisma = {
    saleOrder: {
      fields: { total: 'total' },
      findFirst: async () => ({ ...order }),
      updateMany: jest.fn(async ({ data }: any) => {
        if (order.readyAt) return { count: 0 };
        order.readyAt = data.readyAt;
        return { count: 1 };
      }),
    },
  };
  const notifyClient = jest.fn<any>();
  const service = new PosSaleOrderService(
    prisma as never,
    { log: async () => undefined } as never,
    {} as never,
    { notifyClient } as never,
  );
  return { service, notifyClient };
}

describe('an app order marked ready', () => {
  it('tells the student once, however many times it is tapped', async () => {
    const { service, notifyClient } = setup();
    const order = await service.markReady('o1');
    expect(order.readyAt).toBeInstanceOf(Date);
    await service.markReady('o1');
    expect(notifyClient).toHaveBeenCalledTimes(1);
    expect(notifyClient).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ title: 'Votre commande S00042 est prête', url: '/espace/buvette', inboxType: 'STUDENT_ORDER_READY' }),
    );
  });

  it('is refused for other orders, and for a paid or cancelled one', async () => {
    for (const wrong of [{ note: null }, { note: 'ESPACE_REWARD' }, { amountPaid: 6 }, { status: 'CANCELLED' }]) {
      const { service, notifyClient } = setup(wrong);
      await expect(service.markReady('o1')).rejects.toThrow();
      expect(notifyClient).not.toHaveBeenCalled();
    }
  });
});
