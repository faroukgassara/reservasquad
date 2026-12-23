# Biblio Squad Backend

NestJS **11** API with **Prisma 7** and **PostgreSQL**.

## Prerequisites

- Node.js (LTS recommended)
- PostgreSQL reachable from your machine
- Stack overview: [repository root README](../README.md)

## Environment

Create `backend/.env` (never commit secrets). Important keys:

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` / `HOST` | HTTP listen (default `4000` / `0.0.0.0`) |
| `FRONT_URL` | Public address of the web app: links in e-mails, and the only website allowed to call the API |
| `JWT_*` | Access, refresh, and reset-password secrets & TTLs |
| `SMTP_*` / `MAIL_SECURE` | Transactional email |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / … | Seeded super-admin |
| `ENVIRONMENT` | `development` on your machine, `production` on a server. The API documentation (`/api`) exists only in development with a local `FRONT_URL` |
| `SCHEDULED_JOBS` | `on` to run reminders, scheduled sends and the nightly backup. Off if unset, except on Render |
| `BACKUP_DIR` | Folder outside the project for the nightly backup (see [Backups](#backups)) |
| `PG_BIN` | Folder of `pg_dump`, only if it is not on the PATH |
| `DEV_DATABASE_HOST` | Host of your own development database (see below) |

Typed loading: `src/common/env/env.ts`.

## Development database

Never develop against the live database. In the Neon console, create a **branch** (or run
PostgreSQL locally), then in your `backend/.env`:

1. Set `DATABASE_URL` to the branch's connection string.
2. Set `DEV_DATABASE_HOST` to that string's host name. `migrate dev`, `migrate reset`, `db push`
   and the test-data seeds refuse any other remote database.
3. Leave `SCHEDULED_JOBS` unset.

A branch copies real customers: use a test mailbox in `SMTP_*` and different `VAPID_*` keys,
so that nothing you click reaches them.

## Prisma (ORM 7)

- Connection / migrate config: **`prisma.config.ts`** (not only `schema.prisma`).
- Client output: **`src/generated/prisma`** (`npm run prisma:generate`; also `postinstall`).
- Driver: **`pg`** via **`@prisma/adapter-pg`** (`src/prisma/prisma.service.ts`).
- Prefer **`npx prisma migrate deploy`** (or `npm run prisma:migrate`) over `db push` so history stays consistent.
- Seed does **not** always auto-run after migrate in v7 — use **`npm run seed`**.

## Seeding

`npm run seed` / `npm run seed:prod` (and therefore `npm run start:deploy`) only make sure the admin
account exists.

The other seeders import or overwrite business data (catalogue, customers, sales history,
subscriptions, invoices, demo students). They run only with `ALLOW_DATA_IMPORT=true`, for the first
setup of an empty database:

```bash
ALLOW_DATA_IMPORT=true npm run seed
```

Never set this variable on a live server. The sales, subscription and invoice imports also refuse to
run when their tables already hold records.

## Scripts

```bash
npm install

# Database
npm run prisma:migrate    # migrate deploy + generate
npm run seed              # local seeder (ts-node)
npm run seed:prod         # after build

# App
npm run start:dev         # watch
npm run start             # dist/main (needs build)
npm run start:prod
npm run build

# Prisma helpers
npm run prisma:generate
npm run prisma:setup      # migrate dev + generate (interactive)
npm run prisma:reset      # destructive

# Quality
npm run lint
npm run test
```

## Deploy on Render (Neon)

| Render setting | Value |
| :--- | :--- |
| Build command | `npm install && npm run build` |
| Start command | `npm run start:deploy` |

Scheduled jobs run on Render automatically; on any other host set `SCHEDULED_JOBS=on`.
Admins see a warning on their home page while the jobs are off, or while the last backup is missing or late.

Set `DATABASE_URL` to your Neon **pooled** connection string. Migrations auto-use a **direct** connection by stripping `-pooler` from the hostname (or set `DIRECT_URL` explicitly).

API default: **http://localhost:4000**

## Backups

Nothing is backed up unless this is set up. Three things to cover:

1. **Database history at the provider.** In the Neon console, open the project's settings and
   check how far back a restore can go. Raise it if it is shorter than the time it could take
   to notice a mistake.
2. **A copy outside the provider.** With `BACKUP_DIR` and `SCHEDULED_JOBS=on` in `backend/.env`, the API
   makes one every night at 3:20 (Tunis) and tries again every hour if it failed. To make one now:
   ```bash
   BACKUP_DIR=/mnt/backups/bibliosquad npm run backup
   ```
   Needs `pg_dump` of the same major version as the database or newer (`PG_BIN` if it is not
   on the PATH). The folder holds customer data: keep it private.
3. **Uploaded files.** The command copies `UPLOAD_DIR` (default `backend/public`), so it must run
   where those files are. On Render, files written outside a persistent disk are lost at every
   deploy: attach a disk and point `UPLOAD_DIR` to it.

4. **Student stories** are not backed up, on purpose: they are private photos deleted a week after
   they end. They live in `PRIVATE_UPLOAD_DIR` (default `backend/private`), never in `UPLOAD_DIR`,
   which is public. On Render, point it to the attached disk too, or live stories lose their photo
   at each deploy.

**Rehearse a restore** into a new, empty database, at least once and after big changes:

```bash
RESTORE_DATABASE_URL=postgresql://user:password@host:5432/restore_test npm run restore -- /mnt/backups/bibliosquad/<date>
```

It refuses a database that already has tables.

## Is it running?

- `GET /health` answers 200 only when the database answers too, 503 otherwise.
- The web app's `GET /api/health` checks the web app, the API and the database in one address: give
  that one to an uptime monitor.
- `.github/workflows/uptime.yml` calls it about every 30 minutes once the repository variable
  `HEALTH_URL` is set. GitHub e-mails you when it fails.

## Checks

`.github/workflows/checks.yml` runs lint, types, all tests (database tests included, on an empty
database), the build and `npm audit` for both apps at every push. Locally: `npm run lint`, `npm test`.
The database tests are skipped unless `TEST_DATABASE_URL` points to a **local**, disposable database.

## Main modules

Under `src/component/`:

| Area | Notes |
| :--- | :--- |
| `auth` | Login, refresh, reset password; inactive users blocked |
| `user` | Backoffice users (`ADMIN` / `USER`); ADMIN cannot be deactivated/deleted |
| `room` | Rooms with `pricePerHour` |
| `professor` | Professors (entities, not login roles) |
| `reservation` | Bookings; price = hours × room rate; `isPaid` |
| `dailyIncome` | Day totals + charge/investment lines; auto savings/benefits (20%); the month compared with an earlier one; ADMIN |
| `growth` | Open endpoints of the public page (`/public/visit`), visit requests (ADMIN) |

## Further reading


- [../README.md](../README.md)
- [../frontend/README.md](../frontend/README.md)
- [NestJS](https://docs.nestjs.com) · [Prisma](https://www.prisma.io/docs)
