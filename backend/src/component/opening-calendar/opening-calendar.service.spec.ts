import { describe, expect, it, jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import type { AuditService } from 'src/component/audit/audit.service';
import type { PrismaService } from 'src/prisma/prisma.service';
import { OpeningCalendarService } from './opening-calendar.service';
import type { WeekHours } from './opening-calendar.rules';

type ScheduleRow = { id: string; name: string; color: string; week: unknown; isDefault: boolean; createdAt: Date };
type DayRowDb = { date: Date; scheduleId: string; note: string | null };
type DateWhere = { date?: { gte?: Date; lte?: Date }; scheduleId?: string };

const RAMADAN_WEEK: WeekHours = Array.from({ length: 7 }, () => [
  { opens: '10:00', closes: '17:00' },
  { opens: '21:00', closes: '01:00' },
]);

/** In-memory stand-in for the two tables, with the queries the service uses. */
function fakePrisma() {
  const schedules: ScheduleRow[] = [];
  let days: DayRowDb[] = [];
  let nextId = 1;
  const matches = (row: DayRowDb, where: DateWhere = {}) =>
    (!where.scheduleId || row.scheduleId === where.scheduleId) &&
    (!where.date?.gte || row.date >= where.date.gte) &&
    (!where.date?.lte || row.date <= where.date.lte);

  const tables = {
    openingSchedule: {
      findMany: jest.fn(async () =>
        [...schedules].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || +a.createdAt - +b.createdAt),
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => schedules.find((s) => s.id === where.id) ?? null),
      count: jest.fn(async () => schedules.length),
      create: jest.fn(async ({ data }: { data: Omit<ScheduleRow, 'id' | 'createdAt'> }) => {
        const row = { ...data, isDefault: data.isDefault ?? false, id: `s${nextId++}`, createdAt: new Date(nextId) };
        schedules.push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<ScheduleRow> }) => {
        const row = schedules.find((s) => s.id === where.id)!;
        Object.assign(row, data);
        return row;
      }),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        const index = schedules.findIndex((s) => s.id === where.id);
        return schedules.splice(index, 1)[0];
      }),
    },
    openingDay: {
      findMany: jest.fn(async ({ where }: { where?: DateWhere } = {}) =>
        days.filter((d) => matches(d, where)).sort((a, b) => +a.date - +b.date),
      ),
      count: jest.fn(async ({ where }: { where?: DateWhere } = {}) => days.filter((d) => matches(d, where)).length),
      deleteMany: jest.fn(async ({ where }: { where?: DateWhere } = {}) => {
        const before = days.length;
        days = days.filter((d) => !matches(d, where));
        return { count: before - days.length };
      }),
      createMany: jest.fn(async ({ data }: { data: DayRowDb[] }) => {
        days.push(...data);
        return { count: data.length };
      }),
    },
    reservation: { findMany: jest.fn(async () => []) },
  };
  const tx = { ...tables, $executeRaw: jest.fn(async () => 1) };
  const prisma = { ...tables, $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)) };
  const audit = { log: jest.fn(async (_entry: Record<string, unknown>) => undefined) };
  const service = new OpeningCalendarService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  return { service, audit, rows: () => days };
}

async function withRamadan() {
  const ctx = fakePrisma();
  const [normal, ferme] = await ctx.service.listSchedules();
  const ramadan = await ctx.service.createSchedule({ name: 'Ramadan', color: 'sky', week: RAMADAN_WEEK }, 'admin');
  await ctx.service.applyDays({ from: '2026-12-07', to: '2026-12-21', scheduleId: ramadan.id, note: null }, 'admin');
  await ctx.service.applyDays({ from: '2026-12-11', to: '2026-12-11', scheduleId: ferme.id, note: 'Aïd' }, 'admin');
  return { ...ctx, normal, ferme, ramadan };
}

describe('OpeningCalendarService', () => {
  it('listSchedules creates Normal and Fermé once', async () => {
    const { service } = fakePrisma();
    const first = await service.listSchedules();
    const second = await service.listSchedules();
    expect(second).toHaveLength(2);
    expect(second.map((s) => s.id)).toEqual(first.map((s) => s.id));
    const [normal, ferme] = second;
    expect(normal).toMatchObject({ name: 'Normal', isDefault: true, color: 'slate' });
    expect(normal.week[0]).toEqual([{ opens: '08:00', closes: '00:00' }]);
    expect(ferme).toMatchObject({ name: 'Fermé', color: 'red', isDefault: false });
    expect(ferme.week.every((day) => day.length === 0)).toBe(true);
  });

  it('applyDays with the default and no note deletes rows; with a note keeps them', async () => {
    const { service, rows } = fakePrisma();
    const [normal, ferme] = await service.listSchedules();
    await service.applyDays({ from: '2026-12-11', to: '2026-12-11', scheduleId: ferme.id, note: 'Aïd' }, 'admin');
    expect(rows()).toHaveLength(1);
    await service.applyDays({ from: '2026-12-11', to: '2026-12-11', scheduleId: normal.id, note: null }, 'admin');
    expect(rows()).toHaveLength(0);
    await service.applyDays({ from: '2026-12-11', to: '2026-12-11', scheduleId: normal.id, note: 'Portes ouvertes' }, 'admin');
    expect(rows()).toEqual([{ date: new Date('2026-12-11T00:00:00Z'), scheduleId: normal.id, note: 'Portes ouvertes' }]);
  });

  it('applyDays rejects an unknown schedule and a range that ends before it starts', async () => {
    const { service } = fakePrisma();
    const [normal] = await service.listSchedules();
    await expect(
      service.applyDays({ from: '2026-12-11', to: '2026-12-11', scheduleId: 'nope', note: null }, 'admin'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.applyDays({ from: '2026-12-12', to: '2026-12-11', scheduleId: normal.id, note: null }, 'admin'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deleteSchedule refuses the default and reports removed days', async () => {
    const { service, normal, ramadan, rows } = await withRamadan();
    await expect(service.deleteSchedule(normal.id, 'admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(await service.countScheduleDays(ramadan.id)).toBe(14);
    await expect(service.deleteSchedule(ramadan.id, 'admin')).resolves.toEqual({ removedDays: 14 });
    expect(rows().every((row) => row.scheduleId !== ramadan.id)).toBe(true);
  });

  it('closedOn is open when not configured', async () => {
    const { service } = fakePrisma();
    await expect(service.closedOn('2026-12-11')).resolves.toEqual({ closed: false, note: null });
  });

  it('closedOn reads the Fermé row', async () => {
    const { service } = await withRamadan();
    await expect(service.closedOn('2026-12-11')).resolves.toEqual({ closed: true, note: 'Aïd' });
    await expect(service.closedOn('2026-12-12')).resolves.toEqual({ closed: false, note: null });
    await expect(service.closedDatesBetween('2026-12-01', '2026-12-31')).resolves.toEqual([
      { date: '2026-12-11', note: 'Aïd' },
    ]);
  });

  it('studentCalendar returns today, period and nextChange', async () => {
    const { service, ramadan, normal } = await withRamadan();
    const view = await service.studentCalendar('2026-12-01', '2026-12-31', new Date('2026-12-09T10:00:00Z'));
    expect(view.configured).toBe(true);
    expect(view.today?.scheduleId).toBe(ramadan.id);
    expect(view.period).toMatchObject({
      scheduleName: 'Ramadan',
      startDate: '2026-12-07',
      endDate: '2026-12-10',
      closed: false,
    });
    expect(view.nextChange).toMatchObject({ date: '2026-12-11', closed: true, note: 'Aïd' });
    expect(view.days).toHaveLength(31);
    expect(view.schedules.map((s) => s.id).sort()).toEqual([normal.id, ramadan.id, view.days[10].scheduleId].sort());
  });

  it('studentCalendar tells when a closed place opens again', async () => {
    const { service, ramadan } = await withRamadan();
    const closedDay = await service.studentCalendar('2026-12-01', '2026-12-31', new Date('2026-12-11T10:00:00Z'));
    expect(closedDay.today?.closed).toBe(true);
    expect(closedDay.nextOpen).toMatchObject({ date: '2026-12-12', scheduleId: ramadan.id, closed: false });
    expect(closedDay.nextOpen?.ranges).toEqual(RAMADAN_WEEK[5]);
    const openDay = await service.studentCalendar('2026-12-01', '2026-12-31', new Date('2026-12-09T10:00:00Z'));
    expect(openDay.nextOpen).toBeNull();
  });

  it('studentCalendar reports not configured before the owner sets the hours up', async () => {
    const { service } = fakePrisma();
    const view = await service.studentCalendar('2026-12-01', '2026-12-31', new Date('2026-12-09T10:00:00Z'));
    expect(view).toMatchObject({ configured: false, today: null, nextOpen: null, days: [] });
  });

  it('every write is audited', async () => {
    const { service, audit, ramadan } = await withRamadan();
    await service.updateSchedule(ramadan.id, { name: 'Ramadan 2026', color: 'sky', week: RAMADAN_WEEK }, 'admin');
    await service.deleteSchedule(ramadan.id, 'admin');
    const actions = audit.log.mock.calls.map(([entry]) => (entry as { action: string }).action);
    expect(actions).toEqual(expect.arrayContaining(['CREATE', 'UPDATE', 'DELETE', 'APPLY']));
    for (const [entry] of audit.log.mock.calls) {
      expect(entry).toMatchObject({ entityType: 'OPENING_CALENDAR', userId: 'admin' });
    }
  });
});
