import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { OpeningCalendarService } from 'src/component/opening-calendar/opening-calendar.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { PublicVisitService } from './public-visit.service';
import { VisitRequestService } from './visit-request.service';

/** What a visitor sees before the first visit. Throwaway local database only (it empties tables). */
const url = process.env.TEST_DATABASE_URL;
const isLocal = /^postgres(ql)?:\/\/[^/]*@?(127\.0\.0\.1|localhost)[:/]/.test(url ?? '');
const suite = url && isLocal ? describe : describe.skip;
jest.setTimeout(30000);

const NOW = new Date('2026-12-22T10:00:00Z');
const EVERY_DAY = Array.from({ length: 7 }, () => [{ opens: '08:00', closes: '00:00' }]);

suite('public page of the first visit', () => {
  let prisma: PrismaService;
  let service: PublicVisitService;

  beforeAll(async () => {
    prisma = new PrismaService({ get: () => url } as never);
    await prisma.$connect();
    const calendar = new OpeningCalendarService(prisma, { log: async () => undefined } as never);
    const requests = new VisitRequestService(prisma, {} as never, {} as never, { get: () => ({}) } as never);
    service = new PublicVisitService(prisma, calendar, requests);
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "PosProduct","Room","OpeningDay","OpeningSchedule" CASCADE');
  });

  const product = (name: string, price: number, more: object = {}) => prisma.posProduct.create({ data: { name, price, ...more } });
  const days = (duration: number) => ({ subscriptionDuration: duration, subscriptionUnit: 'DAY' as const });

  it('shows the passes on sale at any hour of the day, the shortest first', async () => {
    await product('Abonnement 7 J journée complet', 28, days(7));
    await product('Abonnement Demi-Journée (Nuit)', 5);
    await product('Abonnement Demi-Journée (JOUR)', 5);
    await product('Abonnement Journée Complet', 8);
    for (const now of [NOW, new Date('2026-12-22T19:00:00Z'), new Date('2026-12-22T04:00:00Z')]) {
      expect((await service.view(now)).passes.map((pass) => pass.kind)).toEqual(['MORNING', 'EVENING', 'DAY', 'LONG']);
    }
  });

  it('leaves out what the team hid, removed or stopped selling, and what is not a pass', async () => {
    await product('Abonnement 30 J journée complet', 88, days(30));
    await product('Abonnement 2 Mois Journée Complet', 148, { subscriptionDuration: 2, subscriptionUnit: 'MONTH', availableInPos: false });
    await product('Abonnement 5 J', 20, { ...days(5), visibleToClients: false });
    await product('Abonnement 3 J', 15, { ...days(3), deletedAt: NOW });
    await product('Pack 1', 6.5);
    await product('Express', 1.5);
    const view = await service.view(NOW);
    expect(view.passes.map((pass) => pass.price)).toEqual([88]);
    expect(view.companyPacks).toEqual([]);
  });

  it('gives the price to stay in the evening, and the company packs, apart from the passes', async () => {
    await product('Supplément nuit', 3);
    await product('Pack Bronze', 540, { subscriptionDuration: 1, subscriptionUnit: 'YEAR' });
    await product('Pack Silver', 900, { subscriptionDuration: 1, subscriptionUnit: 'YEAR' });
    const view = await service.view(NOW);
    expect(view.passes).toEqual([]);
    expect(view.nightExtra).toBe(3);
    expect(view.companyPacks.map((pack) => [pack.name, pack.perMonth])).toEqual([
      ['Bronze', 45],
      ['Silver', 75],
    ]);
  });

  it('shows the rooms with their price, the largest first', async () => {
    await prisma.room.create({ data: { name: 'Salle 3', capacity: 12, pricePerHour: 10 } });
    await prisma.room.create({ data: { name: 'Salle 1', capacity: 18, pricePerHour: 15 } });
    await prisma.room.create({ data: { name: 'Ancienne', capacity: 40, pricePerHour: 1, deletedAt: NOW } });
    expect((await service.view(NOW)).rooms).toEqual([
      { id: expect.any(String), name: 'Salle 1', capacity: 18, pricePerHour: 15, imageUrl: null },
      { id: expect.any(String), name: 'Salle 3', capacity: 12, pricePerHour: 10, imageUrl: null },
    ]);
  });

  it('gives the hours of the next seven days, and when it opens again after a closed day', async () => {
    const normal = await prisma.openingSchedule.create({ data: { name: 'Normal', color: 'slate', week: EVERY_DAY, isDefault: true } });
    const closed = await prisma.openingSchedule.create({ data: { name: 'Fermé', color: 'red', week: [[], [], [], [], [], [], []] } });
    await prisma.openingDay.create({ data: { date: new Date('2026-12-22'), scheduleId: closed.id, note: 'Travaux' } });
    expect(normal.isDefault).toBe(true);
    const { hours } = await service.view(NOW);
    expect(hours?.days).toHaveLength(7);
    expect(hours?.days[0]).toEqual({ date: '2026-12-22', closed: true, note: 'Travaux', ranges: [] });
    expect(hours?.days[1]).toEqual({ date: '2026-12-23', closed: false, note: null, ranges: [{ opens: '08:00', closes: '00:00' }] });
    expect(hours?.nextOpen).toBe('2026-12-23');
  });

  it('gives the hours of the day before too, on the first day of a month as well: an evening can end after midnight', async () => {
    const ramadan = Array.from({ length: 7 }, () => [{ opens: '20:00', closes: '02:00' }]);
    await prisma.openingSchedule.create({ data: { name: 'Ramadan', color: 'slate', week: ramadan, isDefault: true } });
    const { hours } = await service.view(new Date('2027-02-28T23:30:00Z')); // 00:30 in Tunis, on the 1st of March
    expect(hours?.days[0].date).toBe('2027-03-01');
    expect(hours?.before).toEqual({ date: '2027-02-28', ranges: [{ opens: '20:00', closes: '02:00' }] });
  });

  it('takes requests as soon as there is a table to keep them', async () => {
    expect((await service.view(NOW)).requestsOpen).toBe(true);
  });

  it('says nothing about the hours while the team has not set them', async () => {
    expect((await service.view(NOW)).hours).toBeNull();
  });
});
