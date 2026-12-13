import { describe, expect, it, jest } from '@jest/globals';
import { ReservationService } from './reservation.service';

const START = new Date('2099-12-18T13:00:00Z');
const END = new Date('2099-12-18T15:00:00Z');

function setup(
  booking: Record<string, unknown> = {},
  order: Record<string, unknown> = {},
  over: { debts?: unknown[]; claimed?: number } = {},
) {
  const row: Record<string, any> = {
    id: 'r1', title: null, roomId: 'room', room: { id: 'room', name: 'Salle 1', pricePerHour: 15 }, professorId: null, professor: null,
    clientId: 'c1', client: { id: 'c1', firstName: 'Amel', lastName: 'B' }, saleOrderId: 'o1', startAt: START, endAt: END,
    price: 30, isPaid: false, paidAt: null, status: 'CONFIRMED', notes: null, seriesId: null, deletedAt: null, ...booking,
  };
  const found = { id: 'o1', number: 42, clientId: 'c1', status: 'CONFIRMED', total: 30, amountPaid: 0, invoices: [], ...order };
  if (row.saleOrderId) row.saleOrder = { id: 'o1', number: 42, status: found.status };
  const prisma = {
    $queryRaw: jest.fn(async () => []),
    credit: { findMany: jest.fn(async () => over.debts ?? []), updateMany: jest.fn(async () => ({ count: 1 })) },
    invoice: { findMany: jest.fn(async () => []), updateMany: jest.fn(async () => ({ count: 0 })) },
    room: { findFirst: jest.fn(async () => row.room) },
    saleOrder: {
      findUnique: jest.fn(async () => found),
      update: jest.fn(async (_: unknown) => ({})),
      create: jest.fn(async (_: unknown) => ({ id: 'o2', number: 43 })),
    },
    saleOrderLine: { updateMany: jest.fn(async (_: unknown) => ({ count: 1 })) },
    reservation: {
      findFirst: jest.fn(async ({ where }: { where: { id?: unknown } }) => (where.id === 'r1' ? { ...row } : null)),
      findMany: jest.fn(async (_: unknown) => [{ ...row }]),
      findUniqueOrThrow: jest.fn(async () => ({ ...row })),
      update: jest.fn(async ({ data }: { data: object }) => ({ ...row, ...data })),
      updateMany: jest.fn(async ({ data }: { data: object }) => {
        const count = over.claimed ?? 1;
        if (count) Object.assign(row, data);
        return { count };
      }),
      delete: jest.fn(async (_: unknown) => row),
    },
    $transaction: jest.fn(async (run: (t: unknown) => unknown): Promise<unknown> => run(prisma)),
  };
  const push = { notifyClient: jest.fn() };
  const audit = { log: jest.fn(async (_: unknown) => undefined) };
  const service = new ReservationService(prisma as never, audit as never, push as never);
  return { service, prisma, push, audit };
}

describe('staff changing a room a student booked', () => {
  it('moves the order with it and tells the student', async () => {
    const { service, prisma, push } = setup();
    await service.updateReservation('r1', { startAt: START.toISOString(), endAt: '2099-12-18T16:00:00Z' } as never);
    expect(prisma.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { untaxed: 45, total: 45 } });
    expect(push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ inboxType: 'STUDENT_ROOM_CHANGED' }));
  });

  it('keeps the price of a paid booking', async () => {
    const { service, prisma } = setup({ isPaid: true }, { amountPaid: 30 });
    const updated = await service.updateReservation('r1', { endAt: '2099-12-18T16:00:00Z', price: 45, isPaid: true } as never);
    expect(prisma.saleOrder.update).not.toHaveBeenCalled();
    expect(updated).toMatchObject({ price: 30, isPaid: true });
  });

  it('keeps the price staff agreed when only the day or the hour changes', async () => {
    const { service, prisma } = setup({ price: 20 }, { total: 20 });
    const updated = await service.updateReservation('r1', { startAt: '2099-12-19T13:00:00Z', endAt: '2099-12-19T15:00:00Z' } as never);
    expect(updated).toMatchObject({ price: 20 });
    expect(prisma.saleOrder.update).not.toHaveBeenCalled();
  });

  it('has nothing left to pay once staff waive the price', async () => {
    const { service } = setup();
    const updated = await service.updateReservation('r1', { price: 0 } as never);
    expect(updated).toMatchObject({ price: 0, isPaid: true, paidAt: expect.any(Date) });
  });

  it('makes an order when a free booking gets a price', async () => {
    const { service, prisma } = setup({ saleOrderId: null, price: 0, isPaid: true });
    const updated = await service.updateReservation('r1', { price: 30 } as never, 'staff');
    expect(prisma.saleOrder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ clientId: 'c1', note: 'ESPACE_ROOM', total: 30, status: 'CONFIRMED' }),
    }));
    expect(updated).toMatchObject({ saleOrderId: 'o2', price: 30, isPaid: false, paidAt: null });
  });

  it('refuses to save over a booking the student cancelled meanwhile', async () => {
    const withOrder = setup({}, { status: 'CANCELLED' });
    await expect(withOrder.service.updateReservation('r1', { notes: 'projecteur', status: 'CONFIRMED' } as never)).rejects.toThrow('changed meanwhile');
    const free = setup({ saleOrderId: null, price: 0, isPaid: true }, {}, { claimed: 0 });
    await expect(free.service.updateReservation('r1', { notes: 'projecteur', status: 'CONFIRMED' } as never)).rejects.toThrow('changed meanwhile');
  });

  it('does not bother the student about a note', async () => {
    const { service, push } = setup();
    await service.updateReservation('r1', { notes: 'projecteur', professorId: '', isPaid: false, price: 30 } as never);
    expect(push.notifyClient).not.toHaveBeenCalled();
  });

  it('refuses marking it paid by hand or giving it to a professor', async () => {
    await expect(setup().service.updateReservation('r1', { isPaid: true } as never)).rejects.toThrow('paid at the till');
    await expect(setup().service.updateReservation('r1', { professorId: 'p1' } as never)).rejects.toThrow('booked by a student');
  });

  it('cancels the order with the booking and tells the student', async () => {
    const { service, prisma, push } = setup();
    await service.cancelReservation('r1');
    expect(prisma.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { status: 'CANCELLED' } });
    expect(push.notifyClient).toHaveBeenCalledTimes(1);
    expect(push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ body: expect.stringContaining('rien à payer') }));
  });

  it('sends the student to the reception only for money the till collected', async () => {
    const collected = setup({ isPaid: true }, { amountPaid: 30 });
    await collected.service.cancelReservation('r1');
    expect(collected.push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ body: expect.stringContaining('remboursé') }));

    const debts = [{ id: 'd1', amount: 30, description: 'Commande S00042', payments: [] }];
    for (const cancel of ['cancelReservation', 'deleteReservation'] as const) {
      const onAccount = setup({ isPaid: true }, { amountPaid: 30 }, { debts });
      await onAccount.service[cancel]('r1');
      expect(onAccount.push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ body: expect.stringContaining('rien à payer') }));
      expect(onAccount.audit.log).toHaveBeenCalledWith(expect.objectContaining({ entityType: 'CREDIT', entityId: 'd1', action: 'DELETE' }));
    }
  });

  it('does the same when the booking is deleted, alone or in a group', async () => {
    const one = setup();
    await one.service.deleteReservation('r1');
    expect(one.prisma.saleOrder.update).toHaveBeenCalled();
    const many = setup();
    await many.service.bulkDeleteReservations(['r1']);
    expect(many.prisma.saleOrder.update).toHaveBeenCalled();
    expect(many.push.notifyClient).toHaveBeenCalledTimes(1);
  });

  it('does not bring back a booking whose order is cancelled', async () => {
    const { service } = setup({ deletedAt: new Date() }, { status: 'CANCELLED' });
    await expect(service.restoreReservation('r1')).rejects.toThrow('Its order was cancelled');
    const cancelled = setup({ status: 'CANCELLED' }, { status: 'CANCELLED' });
    await expect(cancelled.service.updateReservation('r1', { status: 'CONFIRMED' } as never)).rejects.toThrow('Its order was cancelled');
  });

  it('tells the student when a cancelled booking is back', async () => {
    const restored = setup({ deletedAt: new Date(), isPaid: true }, { amountPaid: 30 });
    await restored.service.restoreReservation('r1');
    expect(restored.push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ title: 'Votre réservation a changé' }));
    const confirmed = setup({ status: 'CANCELLED', isPaid: true }, { amountPaid: 30 });
    await confirmed.service.updateReservation('r1', { status: 'CONFIRMED' } as never);
    expect(confirmed.push.notifyClient).toHaveBeenCalledWith('c1', expect.objectContaining({ title: 'Votre réservation a changé' }));
  });

  it('keeps a paid booking in the bin until the till refunds it', async () => {
    const paid = setup({ deletedAt: new Date(), isPaid: true }, { amountPaid: 30 });
    await expect(paid.service.hardDeleteReservation('r1')).rejects.toThrow('refund it at the till');
    expect(paid.prisma.reservation.delete).not.toHaveBeenCalled();
    const refunded = setup({ deletedAt: new Date() }, { status: 'CANCELLED' });
    await refunded.service.hardDeleteReservation('r1');
    expect(refunded.prisma.reservation.delete).toHaveBeenCalled();
  });

  it('leaves student bookings out of "mark as paid"', async () => {
    const { service, prisma } = setup();
    await service.bulkMarkPaid(['r1']);
    expect(prisma.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ clientId: null }),
    }));
  });
});
