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
| `FRONT_URL` | Frontend origin (CORS / links) |
| `JWT_*` | Access, refresh, and reset-password secrets & TTLs |
| `SMTP_*` / `MAIL_SECURE` | Transactional email |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / … | Seeded super-admin |
| `ENVIRONMENT` | e.g. `development` |

Typed loading: `src/common/env/env.ts`.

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
npm run test:e2e
```

## Deploy on Render (Neon)

| Render setting | Value |
| :--- | :--- |
| Build command | `npm install && npm run build` |
| Start command | `npm run start:deploy` |

Set `DATABASE_URL` to your Neon **pooled** connection string. Migrations auto-use a **direct** connection by stripping `-pooler` from the hostname (or set `DIRECT_URL` explicitly).

API default: **http://localhost:4000**

## Main modules

Under `src/component/`:

| Area | Notes |
| :--- | :--- |
| `auth` | Login, refresh, reset password; inactive users blocked |
| `user` | Backoffice users (`ADMIN` / `USER`); ADMIN cannot be deactivated/deleted |
| `room` | Rooms with `pricePerHour` |
| `professor` | Professors (entities, not login roles) |
| `reservation` | Bookings; price = hours × room rate; `isPaid` |
| `dailyIncome` | Day totals + charge/investment lines; auto savings/benefits (20%); ADMIN |

## Further reading


- [../README.md](../README.md)
- [../frontend/README.md](../frontend/README.md)
- [NestJS](https://docs.nestjs.com) · [Prisma](https://www.prisma.io/docs)
