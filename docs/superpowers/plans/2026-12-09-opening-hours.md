# Opening Hours with Seasonal Schedules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Students see today's opening hours, seasonal changes (Ramadan, summer) and closed days in the student space. The admin prepares those schedules once, in Settings.

**Architecture:**
- All date logic lives in one pure backend rules file (validation, plus "which hours apply on this day"), unit-tested with Jest.
- A service stores the configuration in two new Prisma tables. The admin saves the whole configuration at once (normal week, seasons, closures), the same draft-then-save pattern as the other Settings tabs.
- The student endpoint returns an already-resolved view, so the frontend only displays it.

**Tech Stack:** NestJS 11 + Prisma 7 + Jest (backend); Next.js 16 + React 19 + TanStack Query + next-intl + Tailwind v4 (frontend).

**Spec:** `docs/superpowers/specs/2026-12-09-opening-hours-design.md`

## Global Constraints

- Shared Neon database: write the migration SQL, but run `prisma migrate deploy` only after the user explicitly says go.
- Never `git commit`. The user commits; leave every change in the working tree.
- All days are Tunis calendar days. Use `tunisDayKey()` from `backend/src/component/student/tunis-time.ts`; never `new Date().toISOString().slice(0, 10)`.
- Dates travel as `"YYYY-MM-DD"` strings and times as `"HH:mm"` (24 h).
- Week arrays are indexed 0 = Monday … 6 = Sunday.
- Resolution order: closure > season > normal.
- Notice window: 3 days. Upcoming list window: 60 days. At most 4 ranges per day.
- Every new UI string goes in `frontend/locales/{fr,en,ar}/common.json`; the layout must work in RTL (use `ms-`/`me-`/`ps-`/`pe-`, never `ml-`/`mr-`).
- Social links and contact details come from `COMPANY` in `frontend/src/lib/pos-api.ts` (website, instagramUrl, facebookUrl, phone, addressLine, city).
- Frontend file style: 4 spaces and semicolons. Do not run the repo's prettier config on existing files.

## Review Focus

1. **Range past midnight (21:00–01:00):** it is valid and is shown on the day it starts, not split. Pinned in Task 1 (`validateWeek accepts an overnight range`).
2. **Inclusive end date:** a season or closure whose `endDate` is today still applies today. Pinned in Task 1 (`season applies on its last day`).
3. **Closure inside a season:** the closure wins and shows its note. Pinned in Task 1 (`closure beats season`).
4. **Nothing configured yet (fresh database):** the student view returns `configured: false` and the home card renders nothing instead of "Fermé". Pinned in Task 1 (`unconfigured view`) and Task 5.
5. **Tunis midnight on a UTC server:** at 23:30 UTC on 7 Dec, "today" is already 8 Dec. Pinned in Task 1 (`today uses Tunis day`).

---

### Task 1: Opening-hours rules (pure functions)

**Files:**
- Create: `backend/src/component/opening-hours/opening-hours.rules.ts`
- Test: `backend/src/component/opening-hours/opening-hours.rules.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export const NOTICE_DAYS = 3;
  export const UPCOMING_DAYS = 60;
  export const MAX_RANGES_PER_DAY = 4;
  export type TimeRange = { opens: string; closes: string };
  export type WeekHours = TimeRange[][];            // length 7, 0 = Monday
  export interface SeasonConfig { id?: string; name: string; startDate: string; endDate: string; week: WeekHours }
  export interface ClosureConfig { id?: string; date: string; endDate: string | null; note: string | null }
  export interface OpeningConfig { normal: WeekHours | null; seasons: SeasonConfig[]; closures: ClosureConfig[] }
  export type DaySource = 'normal' | 'season' | 'closure';
  export interface ResolvedDay { date: string; weekday: number; ranges: TimeRange[]; closed: boolean; source: DaySource; label: string | null }
  export interface UpcomingChange { kind: 'season' | 'closure'; label: string | null; startDate: string; endDate: string }
  export interface OpeningHoursView {
    configured: boolean;
    today: ResolvedDay | null;
    next7: ResolvedDay[];          // today + 6 days
    normalWeek: WeekHours | null;
    upcoming: UpcomingChange[];    // starting after today and within UPCOMING_DAYS, sorted by startDate
    notice: UpcomingChange | null; // first upcoming starting 1..NOTICE_DAYS days after today
  }
  export function validateWeek(week: unknown): string | null;            // null = valid, else an English message
  export function validateConfig(config: OpeningConfig): string | null;  // runs validateWeek on every week; checks dates, endDate >= startDate, seasons not overlapping
  export function resolveDay(date: string, config: OpeningConfig): ResolvedDay;
  export function buildOpeningView(config: OpeningConfig, now?: Date): OpeningHoursView;
  ```
- `label`: the season name for a season, the closure's note for a closure, null for normal.
- A day with no normal schedule configured and no season resolves to `closed: true`, `source: 'normal'`.

- [ ] **Step 1: Write the failing tests**

  Build fixtures with `normal` = Mon–Sat `[{opens:'08:00',closes:'22:00'}]` and Sun `[]`, plus a season `Ramadan` from 2027-02-08 to 2027-03-09 with every day `[{opens:'10:00',closes:'17:00'},{opens:'21:00',closes:'01:00'}]`.

  - `validateWeek accepts an overnight range`: `validateWeek(week with [{opens:'21:00',closes:'01:00'}])` → `null`.
  - `validateWeek rejects bad input`: each of these returns a string:
    - a week of length 6;
    - `'8:00'`;
    - `'24:00'`;
    - opens === closes;
    - two overlapping ranges on one day (08:00–12:00 and 11:00–14:00);
    - 5 ranges on one day.
  - `validateConfig rejects overlapping seasons`: two seasons 2027-07-01..2027-08-31 and 2027-08-15..2027-09-10 → string.
  - `validateConfig rejects end before start`: a season 2027-03-09..2027-02-08 → string. The same for a closure with endDate before date.
  - `normal day`: `resolveDay('2026-12-09', cfg)` (a Wednesday) → `{weekday: 2, closed: false, source: 'normal', label: null, ranges: [08:00–22:00]}`.
  - `sunday closed`: `resolveDay('2026-12-13', cfg).closed === true`.
  - `season applies on its last day`: `resolveDay('2027-03-09', cfg)` → `source: 'season'`, `label: 'Ramadan'`, two ranges. `resolveDay('2027-03-10', cfg).source === 'normal'`.
  - `closure beats season`: with closure `{date:'2027-03-01', endDate:null, note:'Aïd'}`, `resolveDay('2027-03-01', cfg)` → `closed: true, source: 'closure', label: 'Aïd', ranges: []`.
  - `multi-day closure`: closure 2027-01-01..2027-01-03 covers 2027-01-02.
  - `unconfigured view`: `buildOpeningView({normal: null, seasons: [], closures: []}, now)` → `configured: false, today: null, next7: []`.
  - `notice 3 days ahead`: `now = 2027-02-05T10:00:00Z` → `notice` is the Ramadan season. With `now = 2027-02-04T10:00:00Z` → `notice === null`, but `upcoming[0].label === 'Ramadan'`.
  - `today uses Tunis day`: `now = 2026-12-07T23:30:00Z` → `today.date === '2026-12-08'`.
  - `upcoming excludes started and far changes`: a season that started yesterday and one starting in 90 days are both absent from `upcoming`.

- [ ] **Step 2: Run the tests to verify they fail**

  Run: `cd backend && npx jest src/component/opening-hours/opening-hours.rules.spec.ts`
  Expected: FAIL, "Cannot find module './opening-hours.rules'".

- [ ] **Step 3: Implement the rules in `opening-hours.rules.ts`**

  - Weekday from a date key: `(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7`.
  - Day arithmetic on keys goes through UTC dates (add N × 86 400 000 ms, then format `YYYY-MM-DD`).
  - Today's key comes from `tunisDayKey(now)`.
  - Overlap check within a day: sort by `opens`, and treat an overnight range's end as `closes + 24h`.

- [ ] **Step 4: Run the tests to verify they pass**

  Run: `cd backend && npx jest src/component/opening-hours/opening-hours.rules.spec.ts`
  Expected: PASS, all tests green.

---

### Task 2: Prisma models and migration (not applied)

**Files:**
- Modify: `backend/prisma/schema.prisma` (append after `model PosSettings`)
- Create: `backend/prisma/migrations/20261209010000_opening_hours/migration.sql`

**Interfaces:**
- Produces Prisma models:
  ```prisma
  model OpeningSchedule {
    id        String    @id @default(uuid())
    name      String
    /// Both null for the normal week; both set for a season.
    startDate DateTime? @db.Date
    endDate   DateTime? @db.Date
    /// 7 lists of { opens, closes } ("HH:mm"), Monday first.
    week      Json
    updatedAt DateTime  @default(now()) @updatedAt
  }

  model OpeningClosure {
    id      String    @id @default(uuid())
    date    DateTime  @db.Date
    endDate DateTime? @db.Date
    note    String?
  }
  ```

- [ ] **Step 1: Add both models to `schema.prisma`, and write `migration.sql`**

  Write matching `CREATE TABLE` statements in the same style as `20261208030000_student_wheel/migration.sql`, with columns of type `DATE` for the date fields and `JSONB` for `week`.

- [ ] **Step 2: Regenerate the client and type-check**

  Run: `cd backend && npx prisma generate && npx tsc --noEmit -p tsconfig.json`
  Expected: no errors.

  Do NOT run `prisma migrate deploy`. Ask the user first, because the database is shared.

---

### Task 3: Service, DTO and controllers

**Files:**
- Create: `backend/src/dto/opening-hours/opening-hours.dto.ts`
- Create: `backend/src/component/opening-hours/opening-hours.service.ts`
- Create: `backend/src/component/opening-hours/opening-hours.controller.ts`
- Create: `backend/src/component/opening-hours/opening-hours.module.ts`
- Modify: `backend/src/app.module.ts` (import `OpeningHoursModule`)
- Test: `backend/src/component/opening-hours/opening-hours.service.spec.ts`

**Interfaces:**
- Consumes: everything from Task 1; the models from Task 2.
- Produces:
  - `OpeningHoursService.getConfig(): Promise<OpeningConfig>`:
    - converts rows to config: dates as `YYYY-MM-DD` via `toISOString().slice(0, 10)` on the `@db.Date` values;
    - the normal row is the one with null dates.
  - `OpeningHoursService.saveConfig(config: OpeningConfig): Promise<OpeningConfig>`:
    - throws `BadRequestException(validateConfig(...))` when invalid;
    - otherwise, in one `prisma.$transaction`, deletes all `OpeningSchedule` and `OpeningClosure` rows and recreates them;
    - returns `getConfig()`.
  - `OpeningHoursService.getStudentView(now?: Date): Promise<OpeningHoursView>` = `buildOpeningView(await getConfig(), now)`.
  - Routes, each wrapped like `StudentWheelController` (try / `sendCaughtError`, `{ statusCode, data }` body):
    - `GET /student/opening-hours`, `@Roles({ roles: ['STUDENT'] })`, returns `OpeningHoursView`;
    - `GET /backoffice/opening-hours`, `@Roles({ roles: ['ADMIN'] })`, returns `OpeningConfig`;
    - `PUT /backoffice/opening-hours`, `@Roles({ roles: ['ADMIN'] })`. The body is validated with `validateBody(SaveOpeningHoursDto, …)` from `src/component/pos/pos.utils`, and the route returns `OpeningConfig`.
  - `SaveOpeningHoursDto` mirrors `OpeningConfig`:
    - class-validator with `ValidateNested` and `Type`;
    - `normal` optional, nullable, an array;
    - `seasons` array with `ArrayMaxSize(50)`;
    - `closures` array with `ArrayMaxSize(200)`;
    - `name` and `note` `MaxLength(80)`;
    - dates `IsDateString`.
  - The week shape is checked by `validateWeek` in the service, not by the DTO.

- [ ] **Step 1: Write the failing service tests**, with a hand-made Prisma mock (`findMany`, `deleteMany`, `createMany`, `$transaction` calling the callback):
  - `saveConfig rejects overlapping seasons`: expect a `BadRequestException`, and `deleteMany` is not called.
  - `saveConfig round-trips`: the rows passed to `createMany` include one schedule with `startDate: null` (normal) and one per season, with `Date` values for the dates.
  - `getStudentView uses stored rows`: `findMany` returns a normal row → `configured === true`.

- [ ] **Step 2: Run the tests to verify they fail**

  Run: `cd backend && npx jest src/component/opening-hours/opening-hours.service.spec.ts`
  Expected: FAIL, module not found.

- [ ] **Step 3: Implement the DTO, service, controller and module, and register the module in `app.module.ts`**

  `OpeningHoursModule` imports `PrismaModule`. Model the controller on `student-wheel.controller.ts`: one student controller class and one admin controller class.

- [ ] **Step 4: Run the tests and the type-check**

  Run: `cd backend && npx jest src/component/opening-hours && npx tsc --noEmit -p tsconfig.json`
  Expected: PASS and no type errors.

---

### Task 4: Frontend API client

**Files:**
- Create: `frontend/src/lib/opening-hours-api.ts`

**Interfaces:**
- Produces the same types as Task 1:
  - `TimeRange`, `WeekHours`, `SeasonConfig`, `ClosureConfig`, `OpeningConfig`, `ResolvedDay`, `UpcomingChange`, `OpeningHoursView`.
- Functions:
  - `fetchOpeningHoursView(): Promise<OpeningHoursView>` → `GET /api/student/opening-hours`;
  - `fetchOpeningConfig(): Promise<OpeningConfig>` → `GET /api/backoffice/opening-hours`;
  - `saveOpeningConfig(config: OpeningConfig): Promise<OpeningConfig>` → `PUT`.
- Query keys: `OPENING_VIEW_QUERY_KEY = ['opening-hours', 'view']` and `OPENING_CONFIG_QUERY_KEY = ['opening-hours', 'config']`.
- Copy the `unwrap` and `authHeaders` pattern from `frontend/src/lib/wheel-api.ts`.
- Add `formatRanges(ranges: TimeRange[]): string`, which joins with `" · "`, e.g. `"10:00–17:00 · 21:00–01:00"`.

- [ ] **Step 1: Write the file, then type-check**

  Run: `cd frontend && npx tsc --noEmit -p tsconfig.json --incremental false`
  Expected: no errors.

---

### Task 5: Student home card and Infos page

**Files:**
- Create: `frontend/src/components/Organisms/Espace/EspaceOpeningHoursCard.tsx`
- Create: `frontend/src/app/[locale]/(espace)/espace/infos/page.tsx`
- Modify: `frontend/src/lib/routes.ts` (`Espace.infos: '/espace/infos'`)
- Modify: `frontend/src/app/[locale]/(espace)/espace/page.tsx` (render the card above `<EspaceWheelHomeCard />`, line ~301)
- Modify: `frontend/src/app/[locale]/(espace)/espace/profil/page.tsx` (a link row to `Routes.Espace.infos`)
- Modify: `frontend/locales/{fr,en,ar}/common.json` (new `espace.infos.*` keys)

**Interfaces:**
- Consumes: Task 4.

**Home card** (a link to `Routes.Espace.infos`):
- It renders nothing while loading, on error, or when `configured === false`.
- **Line 1:**
  - open: "Ouvert aujourd'hui", then `formatRanges`;
  - closed: "Fermé aujourd'hui", with the label when it is a closure.
- **Line 2:** when `today.source === 'season'`, the season label, e.g. "Horaires de Ramadan".
- **Notice line**, when `notice` is set: "Nouveaux horaires à partir du {date}" for a season, or "Fermé le {date}" plus the note for a closure.
  - Show it in the accent colour.
  - Format the date with `Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })`.

**Infos page:**
1. "Cette semaine": the `next7` rows with weekday, date and ranges (or "Fermé" and the label), today highlighted.
2. "Horaires habituels": `normalWeek`, Monday first.
3. "Prochains changements": `upcoming`, hidden when empty.
4. "Nous suivre": Instagram, Facebook and website links (`target="_blank" rel="noopener noreferrer"`), plus a phone link (`tel:`) and the address, all from `COMPANY`.

Use the existing `EspacePageHeader` and the card style of the other espace pages.

- [ ] **Step 1: Build both components, then verify them visually**
  - Make a temporary public preview page `app/[locale]/(public)/menu/zz-hours/page.tsx` that renders the card and the page body with mock `OpeningHoursView` data for four states: normal, season active, closure today, and notice pending.
  - Check it in the built-in browser at 375 px and 1280 px, in fr and ar.
  - Delete the preview page and `.next/dev/types/validator.ts`.

- [ ] **Step 2: Type-check and lint**

  Run: `cd frontend && npx tsc --noEmit -p tsconfig.json --incremental false && npx eslint src/components/Organisms/Espace/EspaceOpeningHoursCard.tsx "src/app/[locale]/(espace)/espace/infos/page.tsx"`
  Expected: no errors.

---

### Task 6: Admin "Horaires" Settings tab

**Files:**
- Create: `frontend/src/components/Organisms/Settings/OrganismOpeningHoursSettings.tsx`
- Modify: `frontend/src/components/Organisms/Settings/SettingsFrame.tsx` (add `'hours'` to `SettingsSection` and `SETTINGS_SECTIONS`, and a nav item with `IconComponentsEnum.clock`)
- Modify: `frontend/src/lib/routes.ts` (`Settings.section` accepts `'hours'`)
- Modify: `frontend/src/app/[locale]/(private)/settings/page.tsx`:
  - `dirty.hours` and `markHours`;
  - `<Div className={activeTab === 'hours' ? '' : 'hidden'}>` with `<OrganismOpeningHoursSettings onDirtyChange={markHours} />`.
- Modify: `frontend/locales/{fr,en,ar}/common.json` (`settings.hours.*`, plus the nav label key used by `SettingsFrame`)

**Interfaces:**
- Consumes: Task 4.
- `OrganismOpeningHoursSettings({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void })`.
- It keeps a draft `OpeningConfig`, compares it with the loaded config for `dirty`, and saves through `saveOpeningConfig`. On success it invalidates both query keys and shows a toast.
- It uses `UnsavedBar` like the Présence tab.

**Layout**, one compact row per day, in the style of the Présence tier editor:
1. **Normal week:** for each of the 7 days, a "Fermé" toggle or 1–4 rows of two `type="time"` inputs (opens, closes). "+ plage" adds a range; ✕ removes one.
2. **Seasons:** a list of cards, each with:
   - a name `Input`;
   - start and end `DatePickerField`s;
   - the same week editor;
   - a delete button.

   "Ajouter une saison" adds a card. Its week is a copy of the normal week, so the admin only edits what changes.
3. **Closed days:** rows with a date, an optional end date, a note and a delete button; "Ajouter un jour de fermeture" adds a row.

The server's validation message (e.g. overlapping seasons) shows as an error toast and the draft is kept.

- [ ] **Step 1: Build the component and wire the tab**

  Verify it on a temporary preview page with mock config (and a no-op save) at 1280 px and 768 px, then delete the preview.

- [ ] **Step 2: Type-check and lint**

  Run: `cd frontend && npx tsc --noEmit -p tsconfig.json --incremental false && npx eslint src/components/Organisms/Settings/OrganismOpeningHoursSettings.tsx src/components/Organisms/Settings/SettingsFrame.tsx`
  Expected: no new errors. The setState-in-effect error on `settings/page.tsx` already exists.

---

### Task 7: Apply the migration and check end to end (needs the user's go-ahead)

- [ ] **Step 1: Ask the user for permission to apply the migration to the shared database.** Then run: `cd backend && npx prisma migrate deploy`
  Expected: "1 migration applied".

- [ ] **Step 2: Check with the user, who can log in**
  - The admin saves the normal week, a Ramadan season and an Aïd closure.
  - The student home shows today's hours, and the Infos page lists the week, the upcoming changes and the links.
