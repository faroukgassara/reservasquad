import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from 'src/prisma/prisma.service';
import { ReservationService } from './reservation.service';

/**
 * What a booking costs after it changes. Throwaway local database only (it empties tables):
 *
 *   TEST_DATABASE_URL=postgresql://user@127.0.0.1:5432/some_empty_test_db npx jest -w 1 int.spec
 */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const slot = (day: number, from: number, to: number) => ({
  startAt: `2027-03-${day}T${String(from).padStart(2, '0')}:00:00.000Z`,
  endAt: `2027-03-${day}T${String(to).padStart(2, '0')}:00:00.000Z`,
});

suite('the price of a booking that changes', () => {
  let prisma: PrismaService;
  let reservations: ReservationService;
  let roomA: string;
  let roomB: string;
  let amel: string;
  let sami: string;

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
    roomB = (await prisma.room.create({ data: { name: 'Salle B', capacity: 10, pricePerHour: 20 } })).id;
    amel = (await prisma.professor.create({ data: { firstName: 'Amel', lastName: 'B' } })).id;
    sami = (await prisma.professor.create({ data: { firstName: 'Sami', lastName: 'K', specialPrice: 45 } })).id;
  });

  /** Two hours, at a price staff typed: the room's own would be 20. */
  const typed = async () =>
    (await reservations.createReservation({ roomId: roomA, professorId: amel, price: 12, ...slot(10, 10, 12) } as never)).id;
  const priceAfter = async (id: string, change: object) =>
    Number((await reservations.updateReservation(id, change as never)).price);

  it('stays when the booking only moves, as when it is dragged in the calendar', async () => {
    const id = await typed();
    expect(await priceAfter(id, slot(11, 14, 16))).toBe(12);
    expect(await priceAfter(id, { ...slot(12, 9, 11), roomId: roomA, professorId: amel })).toBe(12);
  });

  it('is calculated again when the booking gets longer', async () => {
    expect(await priceAfter(await typed(), slot(11, 10, 13))).toBe(30);
  });

  it('is calculated again in another room', async () => {
    expect(await priceAfter(await typed(), { roomId: roomB })).toBe(40);
  });

  it('is calculated again for another teacher', async () => {
    expect(await priceAfter(await typed(), { professorId: sami })).toBe(45);
  });

  it('is the one sent with the change', async () => {
    expect(await priceAfter(await typed(), { ...slot(11, 10, 13), price: 25 })).toBe(25);
  });
});
