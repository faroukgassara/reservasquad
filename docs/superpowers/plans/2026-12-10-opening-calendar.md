# Opening Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "usual week + seasons + closures" opening hours with reusable colored schedules painted on a calendar, shown to students, and make closed days block student day passes and professor bookings.

**Architecture:** A pure rules file resolves any date to its hours (assigned schedule, else the default). A NestJS service stores schedules and one row per colored date, serves the admin and student endpoints, and exposes `closedOn(dateKey)` that the student and portal services call before letting a pass or booking through. The frontend gets one shared month grid used read-only by students and as a range painter by the admin.

**Tech Stack:** NestJS 11, Prisma 7 (Postgres on shared Neon), Jest; Next.js 16, React 19, next-intl (fr/en/ar, RTL), TanStack Query, Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-12-10-opening-calendar-design.md`

## Global Constraints

- Never commit unless the owner asks. There are no commit steps; leave every change uncommitted.
- The migration runs on the shared Neon DB only after the owner's explicit go-ahead (Task 7). Writing the migration file is fine.
- "Today" and every date key are Tunis dates: `tunisDayKey(at?: Date): string` from `backend/src/component/student/tunis-time.ts`.
- Time ranges are `HH:mm` 24-hour, 1–4 per day, no overlaps; `closes <= opens` means past midnight and belongs to the start day.
- Admin routes live under `backoffice/pos/opening-calendar/…` (the frontend only forwards `/api/pos/*` → `backoffice/pos/*`); student routes under `student/opening-calendar` (`/api/student/*` → `student/*`).
- Admin endpoints `@Roles({ roles: ['ADMIN'] })`, student endpoint `@Roles({ roles: ['STUDENT'] })`; controllers use `validateBody`, `sendCaughtError`, `{ statusCode, data }`.
- Any DTO with nested plain objects (weeks of `{ opens, closes }`) must be tested **through the global `ValidationPipe` options** from `backend/src/main.ts` (`transform`, `whitelist`, `enableImplicitConversion`): implicit conversion turns nested objects into empty arrays unless the property uses `@Transform(({ obj }) => obj[key])`.
- Schedule colors are keys from a fixed list: `'slate' | 'sky' | 'emerald' | 'amber' | 'violet' | 'rose' | 'orange' | 'red'`. The frontend maps each key to literal Tailwind classes in one static object.
- Schedule names and day notes: trimmed, 1–40 chars for names, 0–80 for notes, shown as typed in every locale.
- Starting schedules are created on the admin's first `GET schedules`, never by the migration: **Normal** (default, color `slate`, every day `08:00–00:00`) and **Fermé** (color `red`, all days closed).
- Not configured (no default schedule, or the default has no open day) ⇒ students see no hours card, and **nothing is blocked**.
- Staff (till, back-office reservations) are never blocked by closed days.
- Each schedule create/update/delete and each calendar apply/reset is logged with `AuditService.log({ entityType: 'OPENING_CALENDAR', entityId, action, userId, summary })`, summary a one-line French sentence.
- Frontend: no test runner. Verify with `./node_modules/.bin/tsc --noEmit -p tsconfig.json --incremental false`, `./node_modules/.bin/eslint <files>`, and a temporary preview page under `src/app/[locale]/(public)/menu/zz-*/page.tsx` with mock data, deleted afterwards along with `.next/dev/types/validator.ts`. Check fr and ar (RTL), 375px and 1280px.
- Backend: `npx jest <path>`; full suite `npx jest --maxWorkers=2`.

## Review Focus

1. Not configured yet (owner never opened the tab): student endpoints return `configured: false`, nothing blocked — pinned in Task 2 (`closedOn` unconfigured) and Task 3.
2. A schedule whose week has the weekday closed (e.g. Normal with Sunday closed) closes that date for blocking, even with no colored row — pinned in Task 1 (`resolveDate`) and Task 3.
3. Tunis midnight: a booking starting 2026-12-10T23:30:00Z starts on Tunis date 2026-12-11 — pinned in Task 3.
4. Coloring with the default and no note deletes the row; with a note keeps a row — pinned in Task 2.
5. Deleting a schedule removes its day rows (dates go back to default) and the default cannot be deleted — pinned in Task 2.

---

### Task 1: Rules, schema and migration (backend)

**Files:**
- Create: `backend/src/component/opening-calendar/opening-calendar.rules.ts`
- Test: `backend/src/component/opening-calendar/opening-calendar.rules.spec.ts`
- Modify: `backend/prisma/schema.prisma` (replace models `OpeningSchedule`, `OpeningClosure`)
- Create: `backend/prisma/migrations/20261210010000_opening_calendar/migration.sql`

**Interfaces:**
- Produces:
  - `type TimeRange = { opens: string; closes: string }`, `type WeekHours = TimeRange[][]` (7 days, Monday first)
  - `const SCHEDULE_COLORS = ['slate','sky','emerald','amber','violet','rose','orange','red'] as const`, `type ScheduleColor`
  - `interface ScheduleDef { id: string; name: string; color: ScheduleColor; week: WeekHours; isDefault: boolean }`
  - `interface DayRow { date: string; scheduleId: string; note: string | null }`
  - `interface ResolvedDate { date: string; weekday: number; scheduleId: string; note: string | null; ranges: TimeRange[]; closed: boolean }`
  - `interface Period { scheduleId: string; note: string | null; startDate: string; endDate: string }`
  - `validateWeek(week: unknown): string | null` (English message, "Monday: …" with weekday names)
  - `isConfigured(schedules: ScheduleDef[]): boolean` — a default exists and has ≥1 open day
  - `resolveDate(date: string, schedules: ScheduleDef[], rows: Map<string, DayRow>): ResolvedDate`
  - `periodAround(date: string, schedules, rows, maxDays = 366): Period` — consecutive dates with the same `scheduleId` + `note`
  - `nextChange(today: string, schedules, rows, withinDays = 3): (ResolvedDate & { scheduleName: string }) | null`
  - helpers `addDays(date, n)`, `datesBetween(from, to): string[]` (inclusive)

- [ ] **Step 1: Write the failing tests** in `opening-calendar.rules.spec.ts` (import from `@jest/globals`). Fixtures: `NORMAL` (default, every day 08:00–00:00), `FERME` (all closed), `RAMADAN` (every day 10:00–17:00 + 21:00–01:00), `SUNDAY_OFF` (default variant with day 6 empty).
  - `validateWeek accepts 08:00–00:00 and 21:00–01:00` → `null`
  - `validateWeek rejects bad shapes` → non-null for: 6 days; `{ opens: '8:00', closes: '10:00' }`; 5 ranges in a day; overlapping `08:00–12:00` + `11:00–13:00`; a range object missing `closes`
  - `resolveDate falls back to the default` → `resolveDate('2026-12-09', [NORMAL, RAMADAN], new Map())` has `scheduleId: NORMAL.id`, `weekday: 2`, `closed: false`
  - `resolveDate uses the colored row and its note` → row `{ date: '2026-12-11', scheduleId: FERME.id, note: 'Aïd' }` ⇒ `closed: true`, `note: 'Aïd'`, `ranges: []`
  - `resolveDate closes a weekday the schedule marks closed` → with `SUNDAY_OFF` as default, `'2026-12-13'` ⇒ `closed: true`
  - `isConfigured` → `false` for `[]`, `false` for a default with 7 empty days, `true` for `[NORMAL]`
  - `periodAround finds the colored stretch` → rows RAMADAN 2026-12-07..2026-12-21 except 12-11 FERME 'Aïd': `periodAround('2026-12-09', …)` = `{ scheduleId: RAMADAN.id, note: null, startDate: '2026-12-07', endDate: '2026-12-10' }`
  - `nextChange within 3 days` → from `'2026-12-09'` with the rows above ⇒ date `'2026-12-11'`, `closed: true`, `note: 'Aïd'`; from `'2026-12-05'` with RAMADAN starting 12-07 ⇒ `'2026-12-07'`, `scheduleName: 'Ramadan'`; from `'2026-12-01'` ⇒ `null`

- [ ] **Step 2: Run** `cd backend && npx jest src/component/opening-calendar/opening-calendar.rules` — Expected: FAIL (module not found).

- [ ] **Step 3: Implement `opening-calendar.rules.ts`.** Port the time-range validation from `component/opening-hours/opening-hours.rules.ts` (`validateDay`: HH:mm, end += 1440 when `closes <= opens`, sort + no overlap, max 4). Dates are `YYYY-MM-DD` strings handled in UTC (`Date.parse(\`${d}T00:00:00Z\`)`); weekday `(getUTCDay() + 6) % 7`.

- [ ] **Step 4: Run** the same command — Expected: PASS.

- [ ] **Step 5: Schema.** In `schema.prisma` replace the two old models with:
  - `OpeningSchedule { id String @id @default(uuid()) @db.Uuid; name String; color String; week Json; isDefault Boolean @default(false); createdAt DateTime @default(now()); updatedAt DateTime @updatedAt; days OpeningDay[] }`
  - `OpeningDay { date DateTime @id @db.Date; scheduleId String @db.Uuid; schedule OpeningSchedule @relation(fields: [scheduleId], references: [id], onDelete: Cascade); note String?; updatedAt DateTime @updatedAt; @@index([scheduleId]) }`
  Match the id/uuid style of the surrounding models.

- [ ] **Step 6: Migration** `20261210010000_opening_calendar/migration.sql`: `DROP TABLE IF EXISTS "OpeningClosure"; DROP TABLE IF EXISTS "OpeningSchedule";` then the CREATE TABLE / index / FK statements for the two new models. Generate them with `npx prisma migrate diff --from-schema-datamodel <copy of schema before Step 5> --to-schema-datamodel prisma/schema.prisma --script` (no database touched) and paste them after the DROPs; if the diff already emits the drops, keep its output as is. Then `npx prisma generate`.

- [ ] **Step 7: Verify** `npx prisma validate` and `npx jest src/component/opening-calendar` — Expected: valid schema, rules tests PASS. (The old `opening-hours` module still compiles against removed models until Task 2; `tsc` is checked at the end of Task 2.)

---

### Task 2: Service, DTOs, controllers; remove the old module (backend)

**Files:**
- Create: `backend/src/component/opening-calendar/opening-calendar.service.ts`, `opening-calendar.controller.ts`, `opening-calendar.module.ts`
- Create: `backend/src/dto/opening-calendar/opening-calendar.dto.ts`
- Test: `backend/src/component/opening-calendar/opening-calendar.service.spec.ts`, `opening-calendar.dto.spec.ts`
- Modify: `backend/src/app.module.ts` (swap `OpeningHoursModule` → `OpeningCalendarModule`)
- Delete: `backend/src/component/opening-hours/` (all files), `backend/src/dto/opening-hours/`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces (`OpeningCalendarService`, exported by `OpeningCalendarModule`, which imports `PrismaModule`, `AuditModule`):
  - `listSchedules(): Promise<ScheduleDef[]>` — creates Normal + Fermé first if no schedule exists, under `pg_advisory_xact_lock` in a transaction (idempotent)
  - `createSchedule(input: { name; color; week }, userId): Promise<ScheduleDef>` (`isDefault: false`)
  - `updateSchedule(id, input: { name; color; week }, userId): Promise<ScheduleDef>` (never changes `isDefault`)
  - `deleteSchedule(id, userId): Promise<{ removedDays: number }>` — `BadRequestException` for the default
  - `countScheduleDays(id): Promise<number>`
  - `getDays(from: string, to: string): Promise<{ days: DayRow[]; reservationCounts: Record<string, number> }>` — counts confirmed, non-deleted reservations by Tunis start date; range ≤ 366 days
  - `applyDays(input: { from: string; to: string; scheduleId: string | null; note: string | null }, userId): Promise<DayRow[]>` — one transaction: delete rows in range, then insert one row per date unless (`scheduleId` is null) or (`scheduleId` is the default and `note` is empty)
  - `studentCalendar(from: string, to: string, now?: Date): Promise<StudentCalendarView>` — range ≤ 93 days, `from` not before the first day of the current Tunis month
  - `closedOn(date: string): Promise<{ closed: boolean; note: string | null }>` — `{ closed: false, note: null }` when not configured
  - `closedDatesBetween(from: string, to: string): Promise<{ date: string; note: string | null }[]>` — empty when not configured
  - `interface StudentCalendarView { configured: boolean; today: ResolvedDate | null; period: (Period & { scheduleName: string; closed: boolean }) | null /* null when today is the plain default */; nextChange: (ResolvedDate & { scheduleName: string }) | null; days: ResolvedDate[]; schedules: ScheduleDef[] /* used in range + default */ }`
- Routes:
  - `GET student/opening-calendar?from&to` (STUDENT) → `StudentCalendarView`
  - `GET backoffice/pos/opening-calendar/schedules` · `POST …/schedules` · `PUT …/schedules/:id` · `DELETE …/schedules/:id` · `GET …/schedules/:id/days-count` (ADMIN)
  - `GET backoffice/pos/opening-calendar/days?from&to` · `PUT …/days` body `{ from, to, scheduleId: string | null, note?: string | null }` (ADMIN)

- [ ] **Step 1: Write the failing DTO test** `opening-calendar.dto.spec.ts`: a `ValidationPipe` built with the exact options of `main.ts` transforms `{ name: 'Ramadan', color: 'sky', week }` (week = 7 × `[{ opens: '08:00', closes: '00:00' }]`) as `ScheduleInputDto` and `expect(out.week[0]).toEqual([{ opens: '08:00', closes: '00:00' }])`; and rejects `color: 'pink'` (pipe throws).

- [ ] **Step 2: Write the failing service tests** `opening-calendar.service.spec.ts` with an in-memory fake Prisma (`openingSchedule`, `openingDay`, `reservation.findMany`, `$transaction(fn)` passing a tx with `$executeRaw`) and a fake `AuditService` (`log: jest.fn()`):
  - `listSchedules creates Normal and Fermé once` → two calls return the same 2 schedules; `Normal.isDefault === true`, `Normal.week[0]` = `[{ opens: '08:00', closes: '00:00' }]`, `Fermé.color === 'red'`
  - `applyDays with the default and no note deletes rows; with a note keeps them` → apply FERME 12-11..12-11 note 'Aïd' ⇒ 1 row; apply default 12-11 note null ⇒ 0 rows; apply default note 'Portes ouvertes' ⇒ 1 row pointing to default
  - `applyDays rejects an unknown schedule and to < from` → `BadRequestException`
  - `deleteSchedule refuses the default and reports removed days` → default ⇒ `BadRequestException`; RAMADAN with 3 rows ⇒ `{ removedDays: 3 }`, and rows gone
  - `closedOn is open when not configured` → no schedules ⇒ `{ closed: false, note: null }`
  - `closedOn reads the Fermé row` → after FERME on 12-11 note 'Aïd' ⇒ `{ closed: true, note: 'Aïd' }`
  - `studentCalendar returns today, period and nextChange` → rows RAMADAN 12-07..12-21, FERME 12-11 'Aïd', `now = 2026-12-09T10:00:00Z`: `today.scheduleId === RAMADAN.id`, `period.endDate === '2026-12-10'`, `period.scheduleName === 'Ramadan'`, `nextChange.date === '2026-12-11'`, `days.length === 31` for `from 2026-12-01 to 2026-12-31`
  - `every write is audited` → `audit.log` called with `entityType: 'OPENING_CALENDAR'` for create, update, delete, apply

- [ ] **Step 3: Run** `npx jest src/component/opening-calendar` — Expected: FAIL (missing modules).

- [ ] **Step 4: Implement** the DTOs (`ScheduleInputDto` with `@IsString() @MaxLength(40) name`, `@IsIn(SCHEDULE_COLORS) color`, `@Transform(({ obj }) => obj.week, { toClassOnly: true }) @IsArray() week`; `ApplyDaysDto` with `@IsDateString({ strict: true })` from/to, `@IsOptional() @IsUUID() scheduleId` nullable, `@IsOptional() @MaxLength(80) note`; `RangeQueryDto` from/to), the service (week validated with `validateWeek` → `BadRequestException`; dates stored as `new Date(key + 'T00:00:00Z')`, read back with `toISOString().slice(0,10)`), the two controllers (student + admin, admin gets `req.user.id` for audit) and the module. Remove the old `opening-hours` folders and swap the module in `app.module.ts`.

- [ ] **Step 5: Run** `npx jest src/component/opening-calendar` and `npx tsc --noEmit -p tsconfig.json` — Expected: PASS, no type errors.

---

### Task 3: Closed days block day passes and professor bookings (backend)

**Files:**
- Modify: `backend/src/component/student/student.service.ts` (`enter`, `applyPass`, the reward-pass redeem near `ensurePassInHours` at ~line 1350, constructor), `student.module.ts` (import `OpeningCalendarModule`)
- Modify: `backend/src/component/portal/portal.service.ts` (`schedule`, `book`, constructor), `portal.module.ts`
- Modify: `backend/src/component/student/student-leaderboard.spec.ts` (extra constructor arg)
- Test: `backend/src/component/student/student-closed-day.spec.ts`, `backend/src/component/portal/portal-closed-day.spec.ts`

**Interfaces:**
- Consumes: `OpeningCalendarService.closedOn(date)`, `closedDatesBetween(from, to)`.
- Produces:
  - `StudentService.enter()` response gains `closedToday: { note: string | null } | null`; when set, `canApply` is `false` and `passes` is `[]`.
  - `applyPass` and the reward-pass redeem throw `BadRequestException('Biblio Squad est fermé aujourd’hui' + (note ? \` (${note})\` : ''))` on a closed Tunis day, before any write.
  - `PortalService.schedule()` response gains `closedDates: { date: string; note: string | null }[]` (Tunis date keys covering `from..to`).
  - `PortalService.book()` throws `BadRequestException(\`Biblio Squad est fermé le ${date}\` + (note ? \` (${note})\` : ''))` when the booking's Tunis start date is closed, after `assertBookableRange`.
  - Constructor: `OpeningCalendarService` is the **last** parameter of both services.

- [ ] **Step 1: Write the failing tests.**
  - `student-closed-day.spec.ts` (construct `StudentService` like `student-leaderboard.spec.ts`, fake `closedOn`): `applyPass refuses a closed day` → `closedOn` resolves `{ closed: true, note: 'Aïd' }` ⇒ rejects with a message containing `Aïd`, and `prisma.subscription.create` not called. `enter reports closedToday` → same mock ⇒ `closedToday` equals `{ note: 'Aïd' }`, `canApply === false`, `passes` equals `[]`.
  - `portal-closed-day.spec.ts`: `book refuses a booking starting on a closed Tunis date` → `startAt: '2026-12-10T23:30:00Z'`, `closedOn` asserted to be called with `'2026-12-11'` and resolving closed ⇒ rejects, `reservationService.createReservation` not called. `schedule returns closedDates` → `closedDatesBetween` mocked ⇒ response `closedDates` equals the mock.

- [ ] **Step 2: Run** `npx jest src/component/student/student-closed-day src/component/portal/portal-closed-day` — Expected: FAIL.

- [ ] **Step 3: Implement** the checks; the Tunis date of the booking is `tunisDayKey(startAt)`; the portal range keys are `tunisDayKey(from)`..`tunisDayKey(to)`. Add `{} as any` for the new arg in `student-leaderboard.spec.ts`.

- [ ] **Step 4: Run** the two specs, then the full suite `npx jest --maxWorkers=2` and `npx tsc --noEmit -p tsconfig.json` — Expected: all PASS (integration specs still skip without `TEST_DATABASE_URL`).

---

### Task 4: Shared month grid, student home card and Infos page (frontend)

**Files:**
- Create: `frontend/src/lib/opening-calendar-api.ts`
- Create: `frontend/src/components/Organisms/OpeningCalendar/OpeningMonthGrid.tsx`
- Rewrite: `frontend/src/components/Organisms/Espace/EspaceOpeningHoursCard.tsx`, `EspaceOpeningHoursInfo.tsx`; keep `espaceOpeningHours.ts` (format hook)
- Modify: `frontend/src/app/[locale]/(espace)/espace/infos/page.tsx` (new query)
- Modify: `frontend/locales/{fr,en,ar}/common.json` (`espace.infos.*`)

**Interfaces:**
- Consumes: Task 2 routes and `StudentCalendarView`.
- Produces:
  - `opening-calendar-api.ts`: the TS mirrors of `TimeRange`, `WeekHours`, `ScheduleColor`, `ScheduleDef`, `DayRow`, `ResolvedDate`, `StudentCalendarView`; `SCHEDULE_COLOR_CLASSES: Record<ScheduleColor, { cell: string; dot: string; chip: string }>` (literal classes, readable in light and dark); query keys `OPENING_STUDENT_KEY = ['opening-calendar','student']`, `OPENING_SCHEDULES_KEY = ['opening-calendar','schedules']`, `OPENING_DAYS_KEY = ['opening-calendar','days']`; `fetchStudentCalendar(from, to)`, `fetchSchedules()`, `createSchedule`, `updateSchedule`, `deleteSchedule`, `fetchScheduleDaysCount(id)`, `fetchDays(from, to)`, `applyDays(body)`; `formatRanges(ranges)`, `dateFromKey(key)`, `monthRange(month: Date): { from: string; to: string }` (first..last day key).
  - `OpeningMonthGrid` props: `{ month: Date; todayKey: string; dayInfo: (key: string) => { color: ScheduleColor | null; note: string | null; closed: boolean } ; selected?: { from: string; to: string } | null; onDayPointerDown?(key); onDayPointerEnter?(key); onDayClick?(key) }` — 7 columns Monday first, weekday headers from Intl, today outlined, note shown truncated (hidden on phones, a dot instead), RTL-safe.

- [ ] **Step 1:** Write `opening-calendar-api.ts` and `OpeningMonthGrid.tsx`.
- [ ] **Step 2:** Rewrite the card per spec: open/closed today + ranges, period line when `period` is set and not closed ("Horaires Ramadan · jusqu'au 21 déc."), next change line ("À partir du lundi 7 déc. : horaires Ramadan" / "Fermé le vendredi 11 déc. · Aïd"); renders nothing until loaded and `configured`.
- [ ] **Step 3:** Rewrite the Infos body: today's hours (large) + period; read-only `OpeningMonthGrid` with prev/next limited to current month .. +3 months; tapping a day shows its date, hours and note under the grid; legend of `schedules` (color dot + name, expandable weekly hours via `formatRanges`); the existing "Nous suivre" block unchanged. Remove now-unused `espace.infos.*` keys; add the new ones in fr/en/ar.
- [ ] **Step 4: Verify** tsc + eslint on changed files; preview page with a mock `StudentCalendarView` (Ramadan 12-07..12-21, Fermé 12-11 'Aïd'): card states (open, closed, season, notice) and the Infos page, fr + ar, 375px + 1280px. Delete the preview.

---

### Task 5: Admin "Horaires" tab (frontend)

**Files:**
- Create: `frontend/src/components/Organisms/Settings/OrganismOpeningCalendarSettings.tsx` (exports default `({ onDirtyChange })` and presentational `OpeningCalendarSettingsView` for previews)
- Create: `frontend/src/components/Organisms/Settings/OpeningScheduleEditor.tsx`, `OpeningApplyPanel.tsx`
- Modify: `frontend/src/app/[locale]/(private)/settings/page.tsx` (swap the component in the `hours` tab)
- Delete: `frontend/src/components/Organisms/Settings/OrganismOpeningHoursSettings.tsx`, `frontend/src/lib/opening-hours-api.ts`
- Modify: locales `settings.hours.*`

**Interfaces:**
- Consumes: Task 4's API module and `OpeningMonthGrid`.

- [ ] **Step 1: Schedules part.** Colored chips (default first, "par défaut" badge). Clicking opens `OpeningScheduleEditor`: name input, color swatches (8 keys), week editor reusing the 24-hour `TimeField` + `normalizeTime` behaviour of the old settings file (toggle per day, 1–4 ranges, "+ plage", ✕), "Mêmes horaires tous les jours" copies Monday to all days, Save / Cancel, Delete (hidden for default; confirm modal shows `fetchScheduleDaysCount`). Editor dirty state → `onDirtyChange`. "+ Nouveau planning" opens the editor with a copy of the default's week. Client check before save: name non-empty, every time matches `^([01]\d|2[0-3]):[0-5]\d$`, translated toast otherwise.
- [ ] **Step 2: Calendar part.** `OpeningMonthGrid` with prev/next/today; pointer down + enter (drag) or click then shift-click selects a range; `OpeningApplyPanel` shows the range ("Du 7 au 21 déc."), schedule chips, optional note, the sum of `reservationCounts` in range when the chosen schedule closes any of those dates ("3 réservations existent sur ces dates"), **Appliquer** and **Remettre normal**. Each action calls `applyDays`, invalidates `OPENING_DAYS_KEY` and `OPENING_STUDENT_KEY`, toasts. Legend under the grid.
- [ ] **Step 3: Layout:** laptop+ schedules column (≈320px) beside the calendar; below laptop stacked.
- [ ] **Step 4: Verify** tsc + eslint; preview `OpeningCalendarSettingsView` with mock schedules/days at 1280px and 375px, fr + ar; delete the preview.

---

### Task 6: Closed-day UI on the entry page and the professor portal (frontend)

**Files:**
- Modify: `frontend/src/lib/student-api.ts` (`StudentEnterState.closedToday`), `frontend/src/app/[locale]/(public)/espace/enter/page.tsx`
- Modify: `frontend/src/lib/portal-api.ts` (`PortalSchedule.closedDates`), `frontend/src/app/[locale]/(portal)/portal/book/page.tsx`
- Modify: locales (`espace.passes.closedToday`, `portal.book.closedDay`)

**Interfaces:**
- Consumes: Task 3 response fields.

- [ ] **Step 1:** Entry page: when `closedToday` is set, show a danger-tinted notice instead of the pass catalog: "Biblio Squad est fermé aujourd'hui · Aïd", with a link to `Routes.Espace.infos`.
- [ ] **Step 2:** Portal book page: build `closedByKey = new Map(data.closedDates.map(d => [d.date, d.note]))`; `canBook(day)` also requires `!closedByKey.has(toIsoDateKey(day))`; an empty closed day renders "Fermé · Aïd" instead of "Réserver"; the booking modal surfaces the server message if a closed date slips through.
- [ ] **Step 3: Verify** tsc + eslint on changed files. Visual check of the entry notice via a preview page rendering the notice markup with mock data.

---

### Task 7: Apply the migration (owner go-ahead required)

- [ ] **Step 1:** Ask the owner before running anything on the shared DB. Show the migration name and that it drops `OpeningSchedule` / `OpeningClosure` (test data only) and creates the new tables.
- [ ] **Step 2:** After a clear yes: `cd backend && npx prisma migrate status`, then `npx prisma migrate deploy`, then `npx prisma migrate status` — Expected: "Database schema is up to date!" (the pre-existing extra DB migration `20261102030000_perf_indexes` is not ours; leave it).
- [ ] **Step 3:** Tell the owner to restart the backend and open Settings → Horaires once (this creates Normal and Fermé).
