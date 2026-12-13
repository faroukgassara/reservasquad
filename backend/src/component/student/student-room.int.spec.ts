import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ProductAnalyticsService } from '../analytics/product-analytics.service';
import { PosOrderService } from '../pos/pos-order.service';
import { addDays, todayDateOnly } from '../pos/pos.utils';
import { ReservationService } from '../reservation/reservation.service';
import { StudentPointsService } from './student-points.service';
import { StudentRoomService } from './student-room.service';
import { tunisDayKey } from './tunis-time';

/**
 * A room booked in the app, up to the till and back. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const DAY = tunisDayKey(new Date(Date.now() + 3 * 86_400_000));
const at = (hour: number) => `${DAY}T${String(hour - 1).padStart(2, '0')}:00:00.000Z`; // Tunis hour

suite('a room booked in the app', () => {
  let prisma: PrismaService;
  let rooms: StudentRoomService;
  let reservations: ReservationService;
  let orders: PosOrderService;
  let room: string;
  let ali: { user: string; client: string };
  const push = { sendToClient: jest.fn(async (..._: unknown[]) => undefined) };

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const audit = { log: async () => undefined } as never;
    const calendar = { rangesOn: async () => [{ opens: '08:00', closes: '18:00' }] } as never;
    rooms = new StudentRoomService(prisma, calendar, { notifyStaff: async () => undefined } as never, audit);
    // Whatever the push is called with, keep it: the message tells the student about a refund or not.
    const anyPush = new Proxy({}, { get: () => push.sendToClient }) as never;
    reservations = new ReservationService(prisma, audit, anyPush);
    orders = new PosOrderService(prisma, audit, new StudentPointsService(prisma), {
      recordFromActivatedSubscription: async () => undefined,
    } as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const student = async (firstName: string) => {
    const client = await prisma.creditClient.create({ data: { firstName, lastName: 'Test' } });
    const user = await prisma.user.create({
      data: {
        firstName, lastName: 'Test', email: `${firstName}@local.test`, password: '-', status: 'ACTIVE', imageUrl: '',
        creditClientId: client.id,
      },
    });
    return { user: user.id, client: client.id };
  };

  beforeEach(async () => {
    push.sendToClient.mockClear();
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Reservation","Room","InvoicePayment","Invoice","CreditPayment","Credit","PosPayment","PosOrderLine","PosOrder","PosSession","SaleOrderLine","SaleOrder","Subscription","StudentPointLedger","User","CreditClient" CASCADE',
    );
    await prisma.posSession.create({ data: { openingCash: 0 } });
    room = (await prisma.room.create({ data: { name: 'Salle 1', capacity: 8, pricePerHour: 15, studentBookable: true } })).id;
    ali = await student('ali');
    // Open several connections first, so racing requests really run side by side.
    await Promise.all(Array.from({ length: 6 }, () => prisma.$executeRawUnsafe('SELECT pg_sleep(0.05)')));
  });

  const book = (who = ali, from = 14, hours = 2) =>
    rooms.book(who.user, { roomId: room, date: DAY, startAt: at(from), hours });
  const mine = (who = ali) =>
    prisma.reservation.findFirstOrThrow({ where: { clientId: who.client }, include: { saleOrder: true }, orderBy: { createdAt: 'desc' } });
  const till = (saleOrderId: string, payments: { method: string; amount: number }[], extra: object = {}) =>
    orders.create({
      creditClientId: ali.client,
      lines: [{ saleOrderId, quantity: 1, unitPrice: payments.reduce((sum, p) => sum + p.amount, 0), ...extra }],
      payments,
    } as never) as Promise<{ id: string; lines: { id: string }[] }>;
  const debt = async () =>
    (await prisma.credit.findMany({ where: { clientId: ali.client, deletedAt: null } })).reduce((sum, c) => sum + Number(c.amount), 0);

  it('is paid when the till collects its order, and unpaid again once refunded', async () => {
    await book();
    const booking = await mine();
    expect(booking).toMatchObject({ isPaid: false, status: 'CONFIRMED', saleOrder: { status: 'CONFIRMED' } });

    const sale = await till(booking.saleOrderId!, [{ method: 'CASH', amount: 30 }]);
    expect(await mine()).toMatchObject({ isPaid: true });

    await orders.refund(sale.id, { method: 'CASH', lines: [{ lineId: sale.lines[0].id, quantity: 1 }] } as never);
    expect(await mine()).toMatchObject({ isPaid: false, saleOrder: { status: 'CONFIRMED' } });
  });

  it('put on the client account: cancelling it takes the debt away', async () => {
    await book();
    await till((await mine()).saleOrderId!, [{ method: 'CLIENT_ACCOUNT', amount: 30 }]);
    expect(await mine()).toMatchObject({ isPaid: true });
    expect(await debt()).toBe(30);

    await reservations.cancelReservation((await mine()).id);

    expect(await debt()).toBe(0);
    expect(await mine()).toMatchObject({ status: 'CANCELLED', isPaid: false, saleOrder: { status: 'CANCELLED' } });
  });

  it('paid in cash and cancelled by staff: the refund at the till closes the order', async () => {
    await book();
    const sale = await till((await mine()).saleOrderId!, [{ method: 'CASH', amount: 30 }]);
    await reservations.cancelReservation((await mine()).id);
    expect(await mine()).toMatchObject({ status: 'CANCELLED', saleOrder: { status: 'CONFIRMED' } });

    await orders.refund(sale.id, { method: 'CASH', lines: [{ lineId: sale.lines[0].id, quantity: 1 }] } as never);
    expect(await mine()).toMatchObject({ isPaid: false, saleOrder: { status: 'CANCELLED' } });
  });

  it('a deposit leaves the rest to pay, and the student can no longer cancel', async () => {
    await book();
    const booking = await mine();
    await till(booking.saleOrderId!, [{ method: 'CASH', amount: 10 }]);

    expect((await rooms.overview(ali.user)).bookings[0]).toMatchObject({ price: 30, toPay: 20, isPaid: false, canCancel: false });
    await expect(rooms.cancel(ali.user, booking.id)).rejects.toThrow('Ask at the reception');
  });

  it('two students, the same hour at the same moment: one gets it, with one order', async () => {
    const bea = await student('bea');
    const results = await Promise.allSettled([book(ali), book(bea, 15, 1)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.reservation.count()).toBe(1);
    expect(await prisma.saleOrder.count()).toBe(1);
  });

  it('cancelled while the till takes the money: only one of them goes through', async () => {
    for (let round = 0; round < 5; round += 1) {
      await book(ali, 9 + round, 1);
      const booking = await mine();
      const results = await Promise.allSettled([
        rooms.cancel(ali.user, booking.id),
        till(booking.saleOrderId!, [{ method: 'CASH', amount: 15 }]),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const after = await mine();
      const paid = Number(after.saleOrder!.amountPaid);
      expect([after.status, after.saleOrder!.status, paid]).toEqual(
        results[0].status === 'fulfilled' ? ['CANCELLED', 'CANCELLED', 0] : ['CONFIRMED', 'CONFIRMED', 15],
      );
      // The next round needs a student with nothing left to pay and room for another booking.
      await prisma.reservation.deleteMany();
    }
  });

  it('cancelled while staff save it: the booking and its order end the same way', async () => {
    for (let round = 0; round < 5; round += 1) {
      await book(ali, 9 + round, 1);
      const booking = await mine();
      await Promise.allSettled([
        rooms.cancel(ali.user, booking.id),
        reservations.updateReservation(booking.id, { status: 'CONFIRMED', notes: 'Écran' } as never),
      ]);
      const after = await mine();
      expect(after.saleOrder!.status).toBe(after.status);
      await prisma.reservation.deleteMany();
    }
  });

  it('bookings of one room are one line of the product report, at the hourly price', async () => {
    for (const [from, hours] of [[9, 1], [11, 3]]) {
      await book(ali, from, hours);
      await till((await mine()).saleOrderId!, [{ method: 'CASH', amount: hours * 15 }]);
    }
    await prisma.posSession.updateMany({ data: { status: 'CLOSED', closedAt: new Date() } });

    const report = await new ProductAnalyticsService(prisma).getProductAnalytics({} as never);

    expect(report.topSellingByRevenue).toHaveLength(1);
    expect(report.topSellingByRevenue[0]).toMatchObject({ productName: 'Salle 1', price: 15, totalRevenue: 60, unitsSold: 2 });
  });

  it('a pass asked for in the app renews the one before it, once the till collects it', async () => {
    const pass = (startsIn: number, extra: object) =>
      prisma.subscription.create({
        data: {
          clientId: ali.client, productName: 'Mensuel', duration: 1, unit: 'MONTH',
          startDate: addDays(todayDateOnly(), startsIn), endDate: addDays(todayDateOnly(), startsIn + 30),
          unitPrice: 80, subtotal: 80, taxAmount: 0, total: 80, ...extra,
        },
      });
    const current = await pass(-28, { status: 'ACTIVE' });
    const next = await pass(3, { status: 'DRAFT', note: 'ESPACE_ENTER' });

    await orders.create({
      creditClientId: ali.client,
      lines: [{ subscriptionId: next.id, quantity: 1, unitPrice: 80 }],
      payments: [{ method: 'CASH', amount: 80 }],
    } as never);

    expect(await prisma.subscription.findUniqueOrThrow({ where: { id: next.id } })).toMatchObject({
      status: 'ACTIVE',
      renewedFromId: current.id,
    });
  });
});
