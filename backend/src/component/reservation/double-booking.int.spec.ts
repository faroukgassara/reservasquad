import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReservationService } from './reservation.service';

/**
 * Two requests for the same slot at the same moment. Runs against a throwaway local database only
 * (it empties tables), with the migrations applied:
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest double-booking
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;

const slot = (from: number, to: number, day = 10) => ({
  startAt: `2027-03-${day}T${String(from).padStart(2, '0')}:00:00.000Z`,
  endAt: `2027-03-${day}T${String(to).padStart(2, '0')}:00:00.000Z`,
});

suite('double booking', () => {
  let prisma: PrismaService;
  let reservations: ReservationService;
  let roomA: string;
  let roomB: string;
  let teacher: string;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    reservations = new ReservationService(prisma, { log: async () => undefined } as never, {} as never);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "Reservation","Room","Professor" CASCADE');
    roomA = (await prisma.room.create({ data: { name: 'Salle A', capacity: 10, pricePerHour: 10 } })).id;
    roomB = (await prisma.room.create({ data: { name: 'Salle B', capacity: 10, pricePerHour: 10 } })).id;
    teacher = (await prisma.professor.create({ data: { firstName: 'Amel', lastName: 'B' } })).id;
    // Open several connections first, so racing requests really run side by side.
    await Promise.all(Array.from({ length: 6 }, () => prisma.$executeRawUnsafe('SELECT pg_sleep(0.05)')));
  });

  const book = (roomId: string, from: number, to: number, professorId?: string) =>
    reservations.createReservation({ roomId, professorId, ...slot(from, to) } as never);

  const live = () => prisma.reservation.count({ where: { status: 'CONFIRMED', deletedAt: null } });

  /** Both at once: how many went through, and what the other one was told. */
  async function race(...actions: (() => Promise<unknown>)[]) {
    const results = await Promise.allSettled(actions.map((action) => action()));
    return {
      ok: results.filter((r) => r.status === 'fulfilled').length,
      errors: results.flatMap((r) => (r.status === 'rejected' ? [r.reason as Error] : [])),
    };
  }

  it('one room, two bookings at the same moment: one wins, the other is told why', async () => {
    const { ok, errors } = await race(
      () => book(roomA, 10, 12),
      () => book(roomA, 11, 13),
    );

    expect(ok).toBe(1);
    expect(errors[0]).toBeInstanceOf(ConflictException);
    expect(errors[0].message).toBe('This room is already reserved for the selected time range');
    expect(await live()).toBe(1);
  });

  it('one teacher cannot be booked in two rooms at the same moment', async () => {
    const { ok, errors } = await race(
      () => book(roomA, 10, 12, teacher),
      () => book(roomB, 10, 12, teacher),
    );

    expect(ok).toBe(1);
    expect(errors[0]).toBeInstanceOf(ConflictException);
    expect(errors[0].message).toBe('This professor is already booked for the selected time range');
    expect(await live()).toBe(1);
  });

  it('moving two bookings into the same free slot at once moves only one', async () => {
    const first = await book(roomA, 8, 9);
    const second = await book(roomA, 14, 15);

    const { ok, errors } = await race(
      () => reservations.updateReservation(first.id, slot(11, 12) as never),
      () => reservations.updateReservation(second.id, slot(11, 12) as never),
    );

    expect(ok).toBe(1);
    expect(errors[0]).toBeInstanceOf(ConflictException);
  });

  it('a weekly series and a single booking racing for a slot cannot both take it', async () => {
    const { ok, errors } = await race(
      () =>
        reservations.createReservationSeries({
          roomId: roomA,
          ...slot(10, 11),
          frequency: 'WEEKLY',
          until: '2027-03-31T23:00:00.000Z',
        } as never),
      () => reservations.createReservation({ roomId: roomA, ...slot(10, 11, 17) } as never),
    );

    expect(ok).toBe(1);
    expect(errors[0]).toBeInstanceOf(ConflictException);
  });

  it('still allows back-to-back bookings, and a slot freed by a cancellation or deletion', async () => {
    const morning = await book(roomA, 10, 11, teacher);
    await book(roomA, 11, 12, teacher);
    await reservations.cancelReservation(morning.id);
    const again = await book(roomA, 10, 11);
    await reservations.deleteReservation(again.id);
    await book(roomA, 10, 11);

    expect(await live()).toBe(2);
  });

  it('the database itself refuses an overlap written without the app checks (scripts, imports)', async () => {
    await book(roomA, 10, 12);
    const { startAt, endAt } = slot(11, 13);

    await expect(prisma.reservation.create({ data: { roomId: roomA, startAt, endAt } })).rejects.toThrow();
    expect(await live()).toBe(1);
  });
});
