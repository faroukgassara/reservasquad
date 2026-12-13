import { describe, expect, it, jest } from '@jest/globals';
import { StudentRoomService } from './student-room.service';

const NOW = new Date('2026-12-18T07:30:00Z');
const START = '2026-12-18T13:00:00.000Z';
const book = { roomId: 'room', date: '2026-12-18', startAt: START, hours: 2 };

function setup(over: { coming?: number; unpaid?: number; busy?: unknown[]; price?: number; booking?: Record<string, unknown>; debts?: unknown[] } = {}) {
  const row = {
    id: 'r1', room: { name: 'Salle 1' }, startAt: new Date(START), endAt: new Date('2026-12-18T15:00:00Z'),
    isPaid: false, price: 30, saleOrderId: 'o1', saleOrder: { amountPaid: 0 }, ...over.booking,
  };
  const tx = {
    $queryRaw: jest.fn(async () => []),
    invoice: { findMany: jest.fn(async () => []), updateMany: jest.fn(async () => ({ count: 0 })) },
    credit: { findMany: jest.fn(async () => over.debts ?? []), updateMany: jest.fn(async () => ({ count: 1 })) },
    saleOrder: {
      create: jest.fn(async (_: unknown) => ({ id: 'o1', number: 42 })),
      findUnique: jest.fn(async () => ({
        id: 'o1', number: 42, clientId: 'c1', status: 'CONFIRMED', total: 30, amountPaid: over.debts ? 10 : 0, invoices: [],
      })),
      update: jest.fn(async (_: unknown) => ({})),
    },
    reservation: {
      count: jest.fn(async ({ where }: { where: { isPaid?: boolean } }) => (where.isPaid === false ? over.unpaid ?? 0 : over.coming ?? 0)),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'r1', ...data })),
      updateMany: jest.fn(async (_: unknown) => ({ count: 1 })),
    },
  };
  const prisma = {
    user: { findUnique: jest.fn(async () => ({ creditClient: { id: 'c1', firstName: 'Amel', lastName: 'B', deletedAt: null } })) },
    room: { findMany: jest.fn(async () => []), findFirst: jest.fn(async (_: unknown) => ({ id: 'room', name: 'Salle 1', pricePerHour: over.price ?? 15 })) },
    reservation: {
      // My bookings, or whatever takes the room that day.
      findMany: jest.fn(async ({ where }: { where: { clientId?: string } }) => (where.clientId ? [row] : over.busy ?? [])),
      findFirst: jest.fn(async () => row),
    },
    $transaction: jest.fn(async (run: (t: typeof tx) => unknown) => run(tx)),
  };
  const calendar = { rangesOn: jest.fn(async () => [{ opens: '08:00', closes: '18:00' }]) };
  const notifications = { notifyStaff: jest.fn(async (_: unknown) => undefined) };
  const audit = { log: jest.fn(async (_: unknown) => undefined) };
  const service = new StudentRoomService(prisma as never, calendar as never, notifications as never, audit as never);
  return { service, tx, prisma, notifications };
}

describe('booking a room', () => {
  it('creates the order and the booking together, and tells the staff', async () => {
    const { service, tx, notifications } = setup();
    await service.book('u1', book, NOW);
    expect(tx.saleOrder.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ clientId: 'c1', note: 'ESPACE_ROOM', total: 30, status: 'CONFIRMED' }),
    }));
    expect(tx.reservation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ clientId: 'c1', saleOrderId: 'o1', price: 30, isPaid: false, endAt: new Date('2026-12-18T15:00:00Z') }),
    }));
    expect(notifications.notifyStaff).toHaveBeenCalledWith(expect.objectContaining({ type: 'STUDENT_ROOM_BOOKED' }));
  });

  it('asks only for rooms the owner opened to students', async () => {
    const { service, prisma } = setup();
    await service.book('u1', book, NOW);
    expect(prisma.room.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'room', deletedAt: null, studentBookable: true },
    }));
  });

  it('makes no order for a free room, which counts as paid', async () => {
    const { service, tx } = setup({ price: 0 });
    await service.book('u1', book, NOW);
    expect(tx.saleOrder.create).not.toHaveBeenCalled();
    expect(tx.reservation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ saleOrderId: null, isPaid: true }),
    }));
  });

  it('refuses a third coming booking', async () => {
    await expect(setup({ coming: 2 }).service.book('u1', book, NOW)).rejects.toThrow('You already have 2 room bookings');
  });

  it('refuses while an earlier booking is unpaid', async () => {
    await expect(setup({ unpaid: 1 }).service.book('u1', book, NOW)).rejects.toThrow('Pay your earlier room booking first');
  });

  it('refuses hours somebody took meanwhile', async () => {
    const busy = [{ startAt: new Date('2026-12-18T14:00:00Z'), endAt: new Date('2026-12-18T16:00:00Z') }];
    await expect(setup({ busy }).service.book('u1', book, NOW)).rejects.toThrow('These hours are no longer free');
  });

  it.each(['2026-12-17', '2027-01-02'])('refuses %s, outside the next 14 days', async (date) => {
    await expect(setup().service.book('u1', { ...book, date }, NOW)).rejects.toThrow('up to 14 days ahead');
  });
});

describe('my bookings', () => {
  it('say what is left to pay, and cannot be cancelled here after a deposit', async () => {
    const untouched = await setup().service.overview('u1', NOW);
    expect(untouched.bookings[0]).toMatchObject({ price: 30, toPay: 30, canCancel: true });
    const deposit = await setup({ booking: { saleOrder: { amountPaid: 10 } } }).service.overview('u1', NOW);
    expect(deposit.bookings[0]).toMatchObject({ price: 30, toPay: 20, isPaid: false, canCancel: false });
  });
});

describe('cancelling my booking', () => {
  it('cancels the booking and its order, and tells the staff', async () => {
    const { service, tx, notifications } = setup();
    await service.cancel('u1', 'r1', NOW);
    expect(tx.saleOrder.update).toHaveBeenCalledWith({ where: { id: 'o1' }, data: { status: 'CANCELLED' } });
    // Only as it was read: not moved, and still with the same order.
    expect(tx.reservation.updateMany).toHaveBeenCalledWith({
      where: { id: 'r1', deletedAt: null, status: 'CONFIRMED', startAt: new Date(START), saleOrderId: 'o1' },
      data: { status: 'CANCELLED' },
    });
    expect(notifications.notifyStaff).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ cancelled: true }) }));
  });
  it('is refused when it is paid or too late', async () => {
    await expect(setup({ booking: { isPaid: true, saleOrder: { amountPaid: 30 } } }).service.cancel('u1', 'r1', NOW)).rejects.toThrow('Ask at the reception');
    await expect(setup({ booking: { saleOrder: { amountPaid: 10 } } }).service.cancel('u1', 'r1', NOW)).rejects.toThrow('Ask at the reception');
    await expect(setup().service.cancel('u1', 'r1', new Date('2026-12-18T12:00:00Z'))).rejects.toThrow('Ask at the reception');
  });
  it('is refused when the reception put some of it on the account meanwhile', async () => {
    const debts = [{ id: 'd1', amount: 10, payments: [] }];
    await expect(setup({ debts }).service.cancel('u1', 'r1', NOW)).rejects.toThrow('changed meanwhile');
  });
  it('is open for a free room', async () => {
    const free = setup({ booking: { price: 0, isPaid: true, saleOrderId: null, saleOrder: null } });
    await expect(free.service.cancel('u1', 'r1', NOW)).resolves.toEqual({ id: 'r1' });
  });
});
