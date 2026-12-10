# Opening hours with seasonal schedules: design

## Intent

Clients (students) must always know when Biblio Squad is open, especially when the hours change for a season (Ramadan, summer) or on a holiday. Today the hours live nowhere in the app.

## Goals

- Admin sets the normal weekly hours once.
- Admin prepares seasonal schedules in advance (dates plus their own weekly hours). The app switches automatically on the start date and back after the end date.
- Admin adds one-off closed days (Eid, holidays).
- The student space shows today's hours at a glance and announces an upcoming change a few days ahead.
- An "Infos" page shows the full week, upcoming changes, and the Instagram, Facebook, website and phone links.

## Non-goals

- Push notifications about changes (can be added later on top of this).
- Editing the social links or contact details from the admin. They keep coming from the existing `COMPANY` constant in `frontend/src/lib/pos-api.ts`.
- Blocking reservations or the till outside opening hours.
- Showing hours on the public (logged-out) site.

## Anti-goals

- The admin having to change anything on the day a season starts or ends.
- A student seeing "open" on a day the place is actually closed.

## Approaches considered

- **A. Normal hours plus dated seasonal schedules plus closed days (chosen).** Seasons are prepared once in advance and switch automatically. Most work.
- B. A single weekly schedule edited by hand when the season changes. Simpler, but relies on someone remembering, and clients can't see a change coming.
- C. A free-text block. Fastest, but no "today" status, nothing automatic, and no advance announcement.

The user chose A.

## Design

### Data (backend, Prisma)

- `OpeningSchedule`
  - Fields: `id`, `name` (e.g. "Horaires normaux", "Ramadan 2027"), `startDate` and `endDate` (both null for the normal schedule, required for a season), `week` (JSON) and `updatedAt`.
  - `week` holds 7 days, Monday to Sunday. Each day is a list of time ranges `{ opens: "HH:mm", closes: "HH:mm" }`. An empty list means closed.
  - A day may have several ranges, for split hours (Ramadan: 10:00–17:00 and 21:00–01:00).
  - A range with `closes` earlier than `opens` runs past midnight.
  - Exactly one schedule has no dates: the normal one.
  - Seasons may not overlap each other; the backend rejects an overlap with a clear message.
- `OpeningClosure`: `id`, `date`, optional `endDate` for multi-day closures, optional `note` (e.g. "Aïd").
- All dates are calendar days in Tunis time (Africa/Tunis).

### Resolution rule (one function, used everywhere)

For a given day:

1. A closure covering the day wins: closed, with its note.
2. Otherwise, a season whose dates include the day applies.
3. Otherwise, the normal schedule applies.

### API

- **Students (read-only):** `GET /student/opening-hours` returns:
  - today's resolved hours, with the source (normal, season name, or closure note);
  - the next 7 days resolved;
  - the normal week;
  - upcoming seasons and closures in the next 60 days.
- **Admin (CRUD):** endpoints for schedules and closures, admin role only. Same patterns as the existing settings endpoints.

### Admin UI

A new "Horaires" tab in Settings, built in the same compact style as the Présence tab:

- the normal week editor (each day: closed, or one or more time ranges);
- a list of seasons (name, dates, week editor);
- a list of closed days.

### Student UI

- **Home card**, near the top:
  - "Ouvert aujourd'hui · 08:00–22:00", or "Fermé aujourd'hui · Aïd".
  - When a season applies, its name shows, e.g. "Horaires de Ramadan".
  - From 3 days before a season or closure starts, the card adds a line: "Nouveaux horaires à partir du 8 février".
  - Tapping the card opens the Infos page.
- **Infos page** (new route, reachable from the home card and from the side menu and profile):
  - the next 7 days resolved, with today highlighted;
  - the normal week;
  - upcoming seasons and closures;
  - contact and social links: Instagram, Facebook, website, phone, address.
- All texts in fr, en and ar, with RTL.

## Constraints

- The database is shared (Neon). The migration that creates the two tables runs only after an explicit go-ahead from the user.
- Nothing is committed unless the user asks.
- Reuse the existing primitives (Dropdown, DatePickerField, Input, StatCard style) and the settings page patterns.

## Left to the builder

- Exact component split and query keys.
- The time-range editor's look, matching the existing settings style.
- Whether the side-menu entry uses an existing icon (e.g. `clock`).
