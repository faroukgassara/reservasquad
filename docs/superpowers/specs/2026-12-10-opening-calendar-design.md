# Opening hours as a colored calendar — design

Replaces `2026-12-09-opening-hours-design.md` (usual week + seasons + closures). That approach is dropped: the owner found three separate editors hard to manage.

## Why

Biblio Squad is seasonal, like the school year. Hours change for Ramadan, summer and holidays (Aïd…). Students must always know when the place is open, especially when the hours change. The owner must be able to set that up in a minute, and reuse it every year.

## Goals

- One mental model: **a few reusable schedules + a calendar you color in**.
- Students see the same colored calendar, today's hours, and the next change.
- Next year, Ramadan is not re-created: the owner only colors the new dates.

## Non-goals

- No push notifications or messages when hours change.
- No sync with Google Maps / Google Business Profile.
- No per-room or per-service hours: one set of hours for the place.
- Season hours do not reshape the day-pass time windows (only closed days block).
- No recurring rules ("every first Monday…").

## Anti-goals

- The admin must never re-type a whole week to change a few dates.
- A student must never see hours that contradict the calendar the admin colored.

## Approaches considered

1. **Colored calendar with reusable schedules** — chosen by the owner. One place to look, mistakes are visible, schedules come back every year.
2. Usual week + list of special dates (Google Maps style) — simplest, but one set of hours per period, no per-weekday differences.
3. Sync from Google Business Profile — single source of truth, but needs Google API approval, OAuth, and a dependency on Google.

## The model

**Schedule** — a named, colored weekly template:
- `name` (e.g. "Normal", "Ramadan", "Été", "Fermé"), `color` (one of a fixed palette of ~8 tokens), `week`: 7 days (Monday first), each day closed or 1–4 time ranges `HH:mm–HH:mm`. A range may end after midnight (21:00–01:00); it belongs to the day it starts.
- Exactly one schedule is the **default** ("Normal"). Every day nobody colored uses it. The default cannot be deleted.
- The two starting schedules are created the first time the admin opens the Horaires tab (not by the migration): **Normal** (default, every day 08:00–00:00, matching the day-pass windows in `student-pass-windows.ts`) and **Fermé** (all days closed). Schedule names and notes are shown as typed in every locale, like announcements.
- The default flag never moves: the default can be renamed, recolored and edited, not replaced. A partial unique index keeps exactly one default row.

**Day assignment** — a date colored with a schedule:
- One row per date: `date`, `scheduleId`, optional `note` (e.g. "Aïd", max 80 chars).
- A date has at most one assignment. Coloring again replaces it. "Back to normal" deletes the assignment.
- Coloring with the default schedule and no note is the same as "Back to normal" (the row is deleted). With a note, a row pointing to the default is kept: the cell stays plain and shows the note.
- Deleting a schedule deletes its day rows, past ones included, so those days go back to the default (the admin confirms, with the number of days affected; notes on those days go too).

**Hours of a date** = the assigned schedule's week for that weekday, else the default schedule's week for that weekday.

**A period** (for display) = consecutive dates with the same schedule and the same note.

## Admin — Settings → "Horaires"

Two parts on one screen (side by side on laptop, stacked on phone):

1. **Schedules** — a list of colored chips. Clicking one opens its editor: name, color picker (palette), the 7-day week editor (per day: open/closed toggle, 1–4 ranges as 24-hour text fields, "+ plage", ✕), with a "same hours every day" shortcut that copies Monday to all days. "+ Nouveau planning" starts from a copy of the default's week. Delete (not for the default).
2. **Calendar** — one month at a time, previous/next month, a "today" button. Each day cell is filled with its schedule's color (default days stay plain) and shows the note if any.
   - Click a day, or click-drag / shift-click across days, to select a range.
   - A small panel appears: pick a schedule (colored chips), optional note, **Appliquer**; or **Remettre normal**.
   - Changes are saved immediately per action (no draft / unsaved bar) with a toast; an error toast keeps the calendar as it was. Calendar actions never mark the tab as unsaved; the schedule editor does (the hours tab's existing `onDirtyChange`).
   - Every schedule create/edit/delete and every calendar apply/reset goes to the audit log (`AuditService`) with a one-line French summary, like POS settings.
   - A legend under the calendar lists schedules with their colors.

## Student space

- **Home card** (exists, reworked): "Ouvert aujourd'hui · 08:00–20:00" or "Fermé aujourd'hui · Aïd"; if today is neither the default schedule nor closed, the schedule name ("Horaires Ramadan"); if a different period starts within 3 days, one line: "À partir du lundi 8 févr. : horaires Été" / "Fermé le vendredi 11 déc. · Aïd". Tapping opens the Infos page. Hidden until hours exist (at least the default schedule has one open day).
- **Infos page** (exists, reworked):
  1. Today's hours (big) and the current period ("Ramadan · jusqu'au 21 déc.").
  2. **The colored month calendar**, read-only, from the current month up to 3 months ahead (no past months). Tapping a day shows that date's hours and note under the calendar. Today is outlined.
  3. Legend: each schedule appearing in the visible month, with its weekly hours (collapsed list, one line per weekday).
  4. "Nous suivre": Instagram, Facebook, website, phone, address (unchanged).

## Closed days block the app (owner's decision)

A date is **closed** when its resolved hours have no time range (a "Fermé" day, or a weekday a schedule marks closed). On a closed Tunis date:

- **Student day-pass entry** (student space, `/espace/enter`): `StudentService.listPasses` returns no passes and says the place is closed today (with the day's note, e.g. "Aïd"); `ensurePassInHours`'s caller refuses the entry request with "Fermé aujourd'hui · Aïd". Multi-day abonnements already active are not cancelled; they just cannot open an entry that day.
- **Professor bookings** (`/portal/book`): `PortalService.book` refuses a booking whose start date (Tunis) is closed: "Biblio Squad est fermé le 11 déc. (Aïd)". `PortalService.availability` / `schedule` mark closed dates so the portal calendar shows them as unavailable instead of letting the professor pick a slot and fail.
- **Staff are not blocked**: the till and the back-office reservation calendar keep working on closed days (private events, inventory days). The back-office calendar is unchanged in this build.
- Already-existing bookings on a date that becomes closed are **not** cancelled automatically; the admin's calendar panel shows "3 réservations existent ce jour-là" when coloring a day closed, so staff can handle them.
- Season hours (Ramadan, summer) do **not** change the day-pass windows (08:00–15:00, 15:00–00:00, 08:00–00:00) in this build. Only fully closed days block.

## API

- `GET /student/opening-calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` (STUDENT): schedules used in range (+ default) with their weeks, the per-date resolution for the range (date, scheduleId, note, ranges), today, current period (name, note, start, end), next change within 3 days. Range max 93 days.
- `GET /backoffice/pos/opening-calendar/schedules`, `POST`, `PUT /:id`, `DELETE /:id` (ADMIN).
- `GET /backoffice/pos/opening-calendar/days?from&to` (ADMIN), `PUT /backoffice/pos/opening-calendar/days` with `{ from, to, scheduleId | null, note }` (ADMIN) — colors (or resets, with `null`) every date in the range, in one transaction. Range max 366 days.
- Admin routes live under `backoffice/pos/` because the frontend only forwards `/api/pos/*` there.
- "Today" is the Tunis date (`tunisDayKey`). The current period's end and the next change are computed from today, not limited to the requested range.

## Data

- Tables `OpeningSchedule` (id, name, color, week Json, isDefault, timestamps) and `OpeningDay` (date `@db.Date` primary key, scheduleId FK, note).
- The tables from the dropped design (`OpeningSchedule`, `OpeningClosure`, migration `20261209010000_opening_hours`, already applied to the shared Neon DB) hold only test data. A new migration drops them and creates the new tables. **It runs on the shared DB only after the owner's go-ahead.**

## Code to remove

The dropped design's backend module (`component/opening-hours`, its DTOs and tests) and frontend pieces (`OrganismOpeningHoursSettings`, `EspaceOpeningHoursInfo`, `opening-hours-api.ts`, unused locale keys) are replaced, not kept alongside.

## Calls made by Claude (owner can change)

- Schedules have per-weekday hours, with a "same every day" shortcut (Ramadan with different Friday hours stays possible).
- A note lives on the colored day, not on the schedule, so one "Fermé" schedule serves Aïd, national holidays, etc.
- Saving is immediate per calendar action; schedule edits save with a Save button.
- Students can look 3 months ahead.
- Color palette: fixed tokens from the theme, not free hex.

## Left to the builder

Component structure, the exact palette tokens, the drag-select mechanics (pointer events), skeletons/empty states, and test layout — following existing patterns (`OrganismWheelSettings`, `EspacePageHeader`, `validateBody`, `sendCaughtError`).
