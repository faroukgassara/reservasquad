import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EReservationStatus, Prisma } from 'src/generated/prisma/client';
import { AuditService } from 'src/component/audit/audit.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { tunisDayKey, tunisMidnight } from 'src/component/student/tunis-time';
import {
  SCHEDULE_COLORS,
  addDays,
  datesBetween,
  isConfigured,
  nextChange,
  periodAround,
  resolveDate,
  validateWeek,
  type DayRow,
  type Period,
  type ResolvedDate,
  type ScheduleColor,
  type ScheduleDef,
  type TimeRange,
  type WeekHours,
} from './opening-calendar.rules';

export interface ScheduleInput {
  name: string;
  color: ScheduleColor;
  week: WeekHours;
}

export interface ApplyDaysInput {
  from: string;
  to: string;
  scheduleId: string | null;
  note?: string | null;
}

export interface StudentCalendarView {
  configured: boolean;
  today: ResolvedDate | null;
  /** The stretch today belongs to; null when today is the plain default. */
  period: (Period & { scheduleName: string; closed: boolean }) | null;
  /** A different schedule or note starting within the next 3 days. */
  nextChange: (ResolvedDate & { scheduleName: string }) | null;
  /** When today is closed: the first later date with opening hours (within a year), so students know when to come back. */
  nextOpen: ResolvedDate | null;
  days: ResolvedDate[];
  /** Schedules used in the range, plus the default. */
  schedules: ScheduleDef[];
}

/** Arbitrary constant key for the Postgres advisory lock that serializes the first-use seeding. */
const SEED_LOCK = 7_402_119;
const MAX_ADMIN_RANGE_DAYS = 366;
const MAX_STUDENT_RANGE_DAYS = 93;
/** How far around today a period is searched for its start and end. */
const PERIOD_SEARCH_DAYS = 366;

const EVERY_DAY = (ranges: { opens: string; closes: string }[]): WeekHours =>
  Array.from({ length: 7 }, () => ranges.map((range) => ({ ...range })));

const toDate = (key: string) => new Date(`${key}T00:00:00Z`);
const toKey = (date: Date) => date.toISOString().slice(0, 10);
const span = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;
const cleanNote = (note: string | null | undefined) => note?.trim() || null;
const tunisStartOf = (key: string) => tunisMidnight(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
const json = (week: WeekHours) => week as unknown as Prisma.InputJsonValue;
const rangeLabel = (from: string, to: string) => (from === to ? from : `${from} → ${to}`);

type ScheduleRecord = { id: string; name: string; color: string; week: unknown; isDefault: boolean };

function toDef(row: ScheduleRecord): ScheduleDef {
  const color = (SCHEDULE_COLORS as readonly string[]).includes(row.color) ? (row.color as ScheduleColor) : 'slate';
  return { id: row.id, name: row.name, color, week: row.week as WeekHours, isDefault: row.isDefault };
}

@Injectable()
export class OpeningCalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async loadSchedules(): Promise<ScheduleDef[]> {
    const rows = await this.prisma.openingSchedule.findMany({ orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
    return rows.map(toDef);
  }

  private async loadRows(from: string, to: string): Promise<Map<string, DayRow>> {
    const rows = await this.prisma.openingDay.findMany({ where: { date: { gte: toDate(from), lte: toDate(to) } } });
    return new Map(rows.map((row) => [toKey(row.date), { date: toKey(row.date), scheduleId: row.scheduleId, note: row.note }]));
  }

  private assertRange(from: string, to: string, maxDays: number) {
    if (to < from) throw new BadRequestException('The range ends before it starts');
    if (span(from, to) > maxDays) throw new BadRequestException(`The range cannot exceed ${maxDays} days`);
  }

  private assertSchedule(input: ScheduleInput) {
    if (!input.name?.trim()) throw new BadRequestException('A schedule needs a name');
    if (!(SCHEDULE_COLORS as readonly string[]).includes(input.color)) throw new BadRequestException('Unknown color');
    const problem = validateWeek(input.week);
    if (problem) throw new BadRequestException(problem);
  }

  /** Schedules, default first. The first call creates Normal (default) and Fermé. */
  async listSchedules(): Promise<ScheduleDef[]> {
    const existing = await this.loadSchedules();
    if (existing.length > 0) return existing;
    await this.prisma.$transaction(async (tx) => {
      // Two admins opening the tab at once must not create two defaults.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SEED_LOCK}::bigint)`;
      if ((await tx.openingSchedule.count()) > 0) return;
      await tx.openingSchedule.create({
        data: { name: 'Normal', color: 'slate', week: json(EVERY_DAY([{ opens: '08:00', closes: '00:00' }])), isDefault: true },
      });
      await tx.openingSchedule.create({ data: { name: 'Fermé', color: 'red', week: json(EVERY_DAY([])), isDefault: false } });
    });
    return this.loadSchedules();
  }

  async createSchedule(input: ScheduleInput, userId: string): Promise<ScheduleDef> {
    this.assertSchedule(input);
    const row = await this.prisma.openingSchedule.create({
      data: { name: input.name.trim(), color: input.color, week: json(input.week), isDefault: false },
    });
    await this.audit.log({
      entityType: 'OPENING_CALENDAR',
      entityId: row.id,
      action: 'CREATE',
      userId,
      summary: `Planning horaire « ${row.name} » créé`,
    });
    return toDef(row);
  }

  async updateSchedule(id: string, input: ScheduleInput, userId: string): Promise<ScheduleDef> {
    this.assertSchedule(input);
    const existing = await this.prisma.openingSchedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Schedule not found');
    // The default flag never moves: only name, color and hours change.
    const row = await this.prisma.openingSchedule.update({
      where: { id },
      data: { name: input.name.trim(), color: input.color, week: json(input.week) },
    });
    await this.audit.log({
      entityType: 'OPENING_CALENDAR',
      entityId: id,
      action: 'UPDATE',
      userId,
      summary: `Planning horaire « ${row.name} » modifié`,
    });
    return toDef(row);
  }

  countScheduleDays(id: string): Promise<number> {
    return this.prisma.openingDay.count({ where: { scheduleId: id } });
  }

  /** Its colored days go back to the default schedule. */
  async deleteSchedule(id: string, userId: string): Promise<{ removedDays: number }> {
    const existing = await this.prisma.openingSchedule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Schedule not found');
    if (existing.isDefault) throw new BadRequestException('The default schedule cannot be deleted');
    const removedDays = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.openingDay.deleteMany({ where: { scheduleId: id } });
      await tx.openingSchedule.delete({ where: { id } });
      return count;
    });
    await this.audit.log({
      entityType: 'OPENING_CALENDAR',
      entityId: id,
      action: 'DELETE',
      userId,
      summary: `Planning horaire « ${existing.name} » supprimé (${removedDays} jour(s) remis aux horaires par défaut)`,
    });
    return { removedDays };
  }

  /** Colored dates in the range, and how many confirmed bookings start on each date (Tunis day). */
  async getDays(from: string, to: string): Promise<{ days: DayRow[]; reservationCounts: Record<string, number> }> {
    this.assertRange(from, to, MAX_ADMIN_RANGE_DAYS);
    const [rows, reservations] = await Promise.all([
      this.loadRows(from, to),
      this.prisma.reservation.findMany({
        where: {
          deletedAt: null,
          status: EReservationStatus.CONFIRMED,
          startAt: { gte: tunisStartOf(from), lt: tunisStartOf(addDays(to, 1)) },
        },
        select: { startAt: true },
      }),
    ]);
    const reservationCounts: Record<string, number> = {};
    for (const { startAt } of reservations) {
      const key = tunisDayKey(startAt);
      reservationCounts[key] = (reservationCounts[key] ?? 0) + 1;
    }
    return { days: [...rows.values()], reservationCounts };
  }

  /** Colors every date of the range with a schedule (or back to the default when scheduleId is null). */
  async applyDays(input: ApplyDaysInput, userId: string): Promise<DayRow[]> {
    const { from, to } = input;
    this.assertRange(from, to, MAX_ADMIN_RANGE_DAYS);
    const note = cleanNote(input.note);
    let scheduleName: string | null = null;
    let keepRows = false;
    if (input.scheduleId) {
      const schedule = await this.prisma.openingSchedule.findUnique({ where: { id: input.scheduleId } });
      if (!schedule) throw new BadRequestException('Unknown schedule');
      scheduleName = schedule.name;
      // The default with no note is the same as no row at all.
      keepRows = !schedule.isDefault || note !== null;
    }
    const rows: DayRow[] = keepRows ? datesBetween(from, to).map((date) => ({ date, scheduleId: input.scheduleId!, note })) : [];
    await this.prisma.$transaction(async (tx) => {
      await tx.openingDay.deleteMany({ where: { date: { gte: toDate(from), lte: toDate(to) } } });
      if (rows.length > 0) {
        await tx.openingDay.createMany({ data: rows.map((row) => ({ ...row, date: toDate(row.date) })) });
      }
    });
    await this.audit.log({
      entityType: 'OPENING_CALENDAR',
      entityId: from,
      action: 'APPLY',
      userId,
      summary: scheduleName
        ? `Calendrier des horaires : ${rangeLabel(from, to)} → « ${scheduleName} »${note ? ` (${note})` : ''}`
        : `Calendrier des horaires : ${rangeLabel(from, to)} remis aux horaires par défaut`,
    });
    return rows;
  }

  /** What students see: today, the current period, the next change and each date of the range. */
  async studentCalendar(from: string, to: string, now: Date = new Date()): Promise<StudentCalendarView> {
    this.assertRange(from, to, MAX_STUDENT_RANGE_DAYS);
    const today = tunisDayKey(now);
    if (from < `${today.slice(0, 7)}-01`) throw new BadRequestException('Past months are not available');
    const schedules = await this.loadSchedules();
    if (!isConfigured(schedules)) {
      return { configured: false, today: null, period: null, nextChange: null, nextOpen: null, days: [], schedules: [] };
    }
    const rows = await this.loadRows(addDays(today, -PERIOD_SEARCH_DAYS), to > addDays(today, PERIOD_SEARCH_DAYS) ? to : addDays(today, PERIOD_SEARCH_DAYS));
    const fallback = schedules.find((s) => s.isDefault)!;
    const nameOf = (id: string) => schedules.find((s) => s.id === id)?.name ?? '';
    const todayResolved = resolveDate(today, schedules, rows);
    const plain = todayResolved.scheduleId === fallback.id && todayResolved.note === null;
    const period = plain
      ? null
      : {
          ...periodAround(today, schedules, rows, PERIOD_SEARCH_DAYS),
          scheduleName: nameOf(todayResolved.scheduleId),
          closed: todayResolved.closed,
        };
    let nextOpen: ResolvedDate | null = null;
    for (let step = 1; todayResolved.closed && !nextOpen && step <= PERIOD_SEARCH_DAYS; step++) {
      const candidate = resolveDate(addDays(today, step), schedules, rows);
      if (!candidate.closed) nextOpen = candidate;
    }
    const days = datesBetween(from, to).map((date) => resolveDate(date, schedules, rows));
    const used = new Set([fallback.id, ...days.map((day) => day.scheduleId)]);
    return {
      configured: true,
      today: todayResolved,
      period,
      nextChange: nextChange(today, schedules, rows),
      nextOpen,
      days,
      schedules: schedules.filter((s) => used.has(s.id)),
    };
  }

  /** The opening hours of a Tunis date. A full day while the hours are not set up. */
  async rangesOn(date: string): Promise<TimeRange[]> {
    const schedules = await this.loadSchedules();
    if (!isConfigured(schedules)) return [{ opens: '08:00', closes: '00:00' }];
    return resolveDate(date, schedules, await this.loadRows(date, date)).ranges;
  }

  /** Whether the place is closed on a Tunis date. Never closed while the hours are not set up. */
  async closedOn(date: string): Promise<{ closed: boolean; note: string | null }> {
    const schedules = await this.loadSchedules();
    if (!isConfigured(schedules)) return { closed: false, note: null };
    const day = resolveDate(date, schedules, await this.loadRows(date, date));
    return day.closed ? { closed: true, note: day.note } : { closed: false, note: null };
  }

  async closedDatesBetween(from: string, to: string): Promise<{ date: string; note: string | null }[]> {
    const schedules = await this.loadSchedules();
    if (!isConfigured(schedules) || to < from) return [];
    const rows = await this.loadRows(from, to);
    return datesBetween(from, to)
      .map((date) => resolveDate(date, schedules, rows))
      .filter((day) => day.closed)
      .map((day) => ({ date: day.date, note: day.note }));
  }
}
