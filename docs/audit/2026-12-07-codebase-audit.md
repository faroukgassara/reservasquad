# Biblio Squad: full codebase audit (7 December 2026)

> **Confidential.** This file describes exploitable weaknesses in a live application. Keep it out of any
> public repository and share it only with people who need it. It contains no secret values or customer data.

## Contents
1. [Executive summary](#1-executive-summary)
2. [Method and confidence](#2-method-and-confidence)
3. [Critical](#3-critical)
4. [High](#4-high)
5. [Medium](#5-medium)
6. [Low](#6-low)
7. [Bugs and runtime failures](#7-bugs-and-runtime-failures)
8. [Performance bottlenecks](#8-performance-bottlenecks)
9. [Architectural weaknesses](#9-architectural-weaknesses)
10. [Recommended improvements](#10-recommended-improvements)
11. [Health assessment](#11-health-assessment)
12. [Remediation roadmap](#12-remediation-roadmap)
13. [Appendix](#13-appendix)

Paths are relative to the repository root. The audit covers the working tree as of today, including
uncommitted changes.

---

## 1. Executive summary

The application is a monorepo: a NestJS + Prisma + PostgreSQL API (about 33,000 lines) and a Next.js app
(about 77,000 lines) that proxies every browser call to it. It runs a point-of-sale till, room
reservations, subscriptions, invoices, client credit, a student space with loyalty points, and messaging.

**What is good:** every controller declares its roles and lower-privileged roles are denied by default;
raw SQL is parameterised; reset and activation tokens are hashed and single-use; TypeScript is strict and
both apps type-check cleanly; sales, stock and points commit together; no `.env` secrets are in git history.

**What needs action now:**

| # | Problem | Consequence |
|---|---|---|
| C1 | A refresh token is accepted as a login token on every route | A deactivated, fired or logged-out user keeps full access; student tokens last 10 years |
| C2 | The deploy script can run seeders that empty sales, subscription and invoice tables | One missing bookkeeping row deletes real history |
| H1 | Anyone who knows a customer's e-mail can open their account | Debts, history, points and membership QR exposed |
| H5 | Real customer names, phones and e-mails are committed to git | Leaks with any clone or repository exposure |
| H6–H12 | Money paths have race conditions, refund errors and 2-decimal storage | Double refunds, duplicate sales, books that don't match the till |
| H17 | No backup or restore process exists in the repository | No tested way back from C2 or a bad migration |

**Overall health: C− (functional and reasonably organised, but not yet safe to treat as production-grade).**
Details in [section 11](#11-health-assessment).

## 2. Method and confidence

- Four parallel read-only reviews (security; backend and database; frontend; DevOps and quality), plus
  type-checks, tests, lint and `npm audit` on both apps.
- No server was started, no request was sent, and the database was never contacted.
- Each finding carries a status:
  - **Reproduced**: demonstrated by running code in isolation.
  - **Confirmed**: I re-read the code myself.
  - **Reported**: found by a review pass, with file and line, not re-checked by me.
  - **Unverified**: depends on something outside the repository (server settings, database contents).
- A static audit cannot prove the absence of bugs. Not covered: penetration testing, load testing,
  the production server, and every method behind staff-only routes.

Automated results: backend and frontend type-check pass; 31 test suites / 171 tests pass, covering
**15% of backend lines** (the frontend has no tests); frontend lint reports 12 errors and 31 warnings;
backend lint cannot run (no flat config); `npm audit` reports 31 advisories (backend) and 4 high (frontend).

---

## 3. Critical

### C1. Refresh tokens work as access tokens
**Severity:** Critical · **Status:** Reproduced
**Where:** `backend/src/common/guards/jwt-auth.guard.ts:12,31`; `backend/src/component/auth/jwt-refresh.strategy.ts`

**Problem.** The guard is built with `AuthGuard([accessToken, refreshToken])`, so Passport tries both.
The line `(this as any).strategies = [strategy]` is never read by `@nestjs/passport`. A refresh token fails
the first strategy and passes the second, which does no database check and takes the role from the token.
I confirmed with dummy secrets that a refresh token is accepted with role `ADMIN`.

**Why it matters.** Logout, deactivation, deletion and demotion are all bypassed: those are enforced only by
the access strategy. Refresh tokens live for days, and 3650 days for students
(`backend/src/common/common-services/common-function.ts:13`). An access token is likewise accepted by the
refresh route.

**Fix.** One guard per strategy, plus a test for both directions. Check refresh and logout afterwards.

```ts
class AccessGuard extends AuthGuard(EJwtStrategy.accessToken) {}
class RefreshGuard extends AuthGuard(EJwtStrategy.refreshToken) {}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly access = new AccessGuard();
  private readonly refresh = new RefreshGuard();
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride(IS_PUBLIC_KEY, targets) === true) return true;
    const strategy = this.reflector.getAllAndOverride(STRATEGY_KEY, targets);
    const guard = strategy === EJwtStrategy.refreshToken ? this.refresh : this.access;
    return guard.canActivate(ctx);
  }
}
```

### C2. Deploying can wipe sales, subscriptions and invoices
**Severity:** Critical · **Status:** Confirmed in code; whether it would fire today is Unverified
**Where:** `backend/package.json:15`; `backend/src/component/seeder/seeder.service.ts:18-39`;
`seeder/data/posHistory.seeder.ts:334-337`; `subscriptions.seeder.ts:241`; `invoices.seeder.ts:47-49`

**Problem.** `start:deploy` runs `seed:prod`, which runs every seeder that has no row in the `Seeder` table.
Three of them call `deleteMany({})` on whole tables before importing old CSV data. The row is written only
after success, so a seeder that fails half-way runs again on the next deploy.

**Why it matters.** A restored or re-created database, a lost row, or one failed import deletes live
business records with no confirmation.

**Fix.** Deploy should only ensure the admin account exists. Run data imports by hand, once.

```ts
const seeders = process.env.ALLOW_DATA_IMPORT === 'true' ? ALL_SEEDERS : [superAdmin];
```

Before the next deploy, check that production has all seven `Seeder` rows and take a backup.

---

## 4. High

### H1. Anyone can claim a till customer by e-mail
**Severity:** High · **Status:** Confirmed
**Where:** `backend/src/component/auth/auth.service.ts:377-480` (lookup around line 400)
**Problem.** Public student registration links a new account to an existing customer whose e-mail matches,
and activates it immediately. The code comment shows this is a deliberate choice.
**Why it matters.** Knowing an e-mail is enough to read that person's debts and history, spend their points
and use their membership QR, and it locks the real person out.
**Fix.** Require proof of the mailbox when linking to an existing customer (needs a product decision).

```ts
status: client ? EStatus.INACTIVE : EStatus.ACTIVE,
// after the transaction
if (client) await this.sendActivationEmail(user, await this.issueActivationToken(user));
return { email: user.email, activated: !client };
```

### H2. Script injection through uploaded files
**Severity:** High (Critical if uploads are served on the app's own domain) · **Status:** Confirmed; domain Unverified
**Where:** `backend/src/common/validators/file.validator.ts:13,16`; `backend/src/main.ts:26-33,67`;
`component/student/student.controller.ts:170`; `component/newsletter/newsletter-backoffice.controller.ts:140-143`
**Problem.** SVG is accepted, only the client-declared type and extension are checked, and static files are
served before `helmet()`, so without CSP or `nosniff`. The newsletter upload has no type filter at all.
**Why it matters.** A self-registered student can upload a scripted SVG. If an admin opens it on the app's
domain (which `frontend/src/lib/media-url.ts` says production uses), the script can read the session token.
**Fix.**

```ts
export const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i;   // no svg
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.static(getUploadRoot(), {
  setHeaders: (res) => res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"),
}));
```
Also verify the file's first bytes, and give the newsletter upload an allow-list.

### H3. Changing or resetting a password signs nobody out
**Severity:** High · **Status:** Confirmed
**Where:** `backend/src/component/auth/auth.service.ts:218-270`; `component/user/user.service.ts:103-130`
**Problem.** `tokenVersion` is bumped on deactivation only, not on password reset, password change or role change.
**Why it matters.** A victim who resets a password after a theft does not evict the thief.
**Fix.**

```ts
data: { password: passwordHash, tokenVersion: { increment: 1 } }
// in updateUser
if (dto.password || dto.role || dto.status === EStatus.INACTIVE) data.tokenVersion = { increment: 1 };
```

### H4. Deploy creates demo logins with a password written in the source
**Severity:** High · **Status:** Confirmed in code; presence in production Unverified
**Where:** `backend/src/component/seeder/data/espaceStudents.seeder.ts:13,319-380,645`; `seeder.service.ts:25`
**Problem.** The demo-student seeder has no environment guard. It creates active accounts sharing one
hard-coded password, prints it to the logs, and resets reward settings and the programme start date.
**Why it matters.** Anyone with the code can sign in as those students and place orders that reserve stock.
**Fix.** Remove it from the production list, then check for `@local.test` users and disable them.

```ts
...(process.env.ENVIRONMENT === 'development' ? [{ name: 'espaceStudents', fn: seedEspaceStudents }] : []),
```

### H5. Customer personal data is committed to git
**Severity:** High (Critical if the repository is public) · **Status:** Confirmed; visibility Unverified
**Where:** `backend/src/component/seeder/data/clients.seeder.ts:10-128` (about 155 phone-like values, 94 e-mails);
`subscriptions_history.csv` (about 90 e-mails); `pos_orders_history.csv` (13,500 rows with names and phones)
**Problem.** Real data used for the initial import is part of the source tree and its history.
**Why it matters.** Anyone with a clone has the customer list; a data-protection exposure.
**Fix.** Check who can see the remote, move the files to private storage, then purge history.

```bash
git filter-repo --invert-paths --path backend/src/component/seeder/data/clients.seeder.ts \
  --path-glob 'backend/src/component/seeder/data/*_history.csv'
```
Rewriting history needs every collaborator to re-clone.

### H6. Concurrent requests can refund or pay twice
**Severity:** High · **Status:** Confirmed (not reproduced)
**Where:** `backend/src/component/pos/pos-order.service.ts:201,403-500,992-1070`;
`component/credit/credit.service.ts:531,556`; `component/pos/pos-sale-order.service.ts:197,220`
**Problem.** The remaining quantity or balance is read and then written without a row lock, under
PostgreSQL's default isolation. Double confirm/cancel of a sale order can move stock twice.
**Why it matters.** Two terminals or two quick requests can pay cash out twice or record a payment twice.
**Fix.** Lock first, then read; use conditional updates for status changes.

```ts
await tx.$queryRaw`SELECT id FROM "PosOrder" WHERE id = ${id} FOR UPDATE`;
const claimed = await tx.saleOrder.updateMany({
  where: { id, status: { in: ['DRAFT', 'SENT'] } }, data: { status: 'CONFIRMED' },
});
if (!claimed.count) throw new ConflictException('Already processed');
```

### H7. A lost response can create a duplicate sale
**Severity:** High · **Status:** Confirmed (no idempotency anywhere in POS)
**Where:** `frontend/src/app/[locale]/(pos)/caisse/register/page.tsx:342-399`;
`frontend/src/common/StandardApi/api/index.ts:82`
**Problem.** No idempotency key and no request timeout. If the answer is lost after the sale committed,
the cart stays and the cashier presses validate again.
**Why it matters.** Duplicate sales, stock and points; hung requests spin forever.
**Fix.**

```ts
orderMutation.mutate({ ...payload, requestId: cart.requestId });      // backend: unique column, return existing
fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
```

### H8. Two people can book the same room
**Severity:** High · **Status:** Confirmed
**Where:** `backend/src/component/reservation/reservation.service.ts:104-170,251`
**Problem.** The conflict check and the insert are separate and nothing in the database forbids overlap.
**Why it matters.** A portal booking and a staff booking at the same moment both succeed.
**Fix.** A database constraint (migration; existing overlaps must be cleaned first).

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Reservation" ADD CONSTRAINT room_no_overlap EXCLUDE USING gist
  ("roomId" WITH =, tsrange("startAt","endAt") WITH &&)
  WHERE (status = 'CONFIRMED' AND "deletedAt" IS NULL);
```

### H9. Till session open and close race
**Severity:** High · **Status:** Reported
**Where:** `backend/src/component/pos/pos-session.service.ts:160,223-260`
**Problem.** Two opens can create two open sessions. Close computes totals before its transaction, so a sale
committed in between is in the session but missing from expected cash and daily income.
**Why it matters.** Cash reports and income are wrong with no error shown.
**Fix.** A partial unique index on the open session, and claim the session before summing.

```ts
const claimed = await tx.posSession.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'CLOSED' } });
if (!claimed.count) throw new ConflictException('Session already closed');
// then compute totals with tx
```

### H10. Refunds leave invoices and debts wrong
**Severity:** High · **Status:** Reported
**Where:** `backend/src/component/pos/pos-order.service.ts:505-525,586-610,1060+`
**Problem.** Refunding a sale-order or subscription line does not touch its linked invoice. For a part-cash,
part-credit sale the stored unit price is already discounted but the discount % is kept, so it is applied
twice on refund (2 × 10 at −10%, 9 cash + 9 account: a full refund returns 8.100) and the debt remains.
**Why it matters.** Customers are short-changed and still shown as owing.
**Fix.** Link invoice payments to the order line, reverse them on refund, and don't re-apply the discount.

```ts
data: { ...payment, posOrderLineId: line.id }
return { ...l, unitPrice, discountPct: 0, total };
```

### H11. The full-credit path validates weakly
**Severity:** High · **Status:** Reported
**Where:** `backend/src/component/pos/pos-order.service.ts:780-940` (activation near 906)
**Problem.** Each line is checked against the original balance, so two identical lines create double debt;
a cancelled subscription is forced back to `ACTIVE`; 2-decimal rounding rejects exact balances such as 30.625.
**Why it matters.** Wrong debts and revived subscriptions.
**Fix.**

```ts
if (new Set(ids).size !== ids.length) throw new BadRequestException('Duplicate line');
const amount = round3(lineTotal(quantity, unitPrice, discountPct));
await tx.subscription.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ACTIVE' } });
```

### H12. Money is stored with 2 decimals although the dinar has 3
**Severity:** High · **Status:** Confirmed
**Where:** `backend/prisma/schema.prisma:102,122,144,362-419,575,598`; `pos-order.service.ts:567`
**Problem.** `Credit`, `CreditPayment`, reservation prices, daily income and room prices are `Decimal(10,2)`;
the till works in millimes.
**Why it matters.** A 4.124 DT remainder is stored as 4.12 while the order and invoice say 4.124; totals drift.
**Fix.** Migrate money columns, then keep `Prisma.Decimal` for sums.

```prisma
amount Decimal @db.Decimal(12, 3)
```
```ts
amount: clientAccountAmount.toFixed(3)
```

### H13. The cash difference can hide a shortage
**Severity:** High · **Status:** Confirmed in code; intent needs your confirmation
**Where:** `backend/src/component/pos/pos-session.service.ts:227-230`
**Problem.** The difference is measured against whichever of the opening float or the expected cash is
closer to the count. Float 100, expected 600, counted 100 stores a difference of 0.
**Why it matters.** Missing takings never appear.
**Fix.** Record both figures and compare one total.

```ts
const difference = round3(dto.countedFloat + dto.removedCash - expectedCash);
```

### H14. Hard delete erases financial history
**Severity:** High · **Status:** Reported
**Where:** `backend/src/component/credit/credit.service.ts:217`; cascades at `schema.prisma:503,524,556,573,596,691,702`
**Problem.** Permanently deleting a client cascades away debts, payments and points; deleting a product
removes its purchase entries.
**Why it matters.** Accounting records disappear and cannot be rebuilt.
**Fix.** Refuse when history exists, or restrict at the database.

```prisma
client CreditClient @relation(fields: [clientId], references: [id], onDelete: Restrict)
```

### H15. Subscription reminders are marked sent when e-mail fails
**Severity:** High · **Status:** Reported
**Where:** `backend/src/component/pos/pos-subscription.service.ts:982,1147`
**Problem.** `sendMail` returns `null` instead of throwing and the result is ignored.
**Why it matters.** During an SMTP outage, members are never reminded and the log says they were.
**Fix.**

```ts
if (!(await this.emailService.sendMail(mail))) throw new Error('SMTP send failed');
```

### H16. Server errors are not logged, and their details go to the client
**Severity:** High · **Status:** Confirmed
**Where:** `backend/src/common/filter/exception.filter.ts:20-30`; `common/utils/caught-error.util.ts`;
Next route handlers returning `details: message`
**Problem.** Non-HTTP exceptions are spread into the response (Prisma codes and metadata) and recorded nowhere.
**Why it matters.** Production failures are invisible to you and informative to an attacker.
**Fix.**

```ts
if (!(exception instanceof HttpException)) {
  this.logger.error(exception?.stack ?? exception);
  if (exception?.code === 'P2002') return response.status(409).send({ message: 'Already exists' });
  return response.status(500).send({ statusCode: 500, message: 'Internal server error' });
}
```

### H17. No backup or restore process
**Severity:** High · **Status:** Confirmed in the repository; provider settings Unverified
**Where:** `frontend/src/app/[locale]/(private)/backup/` and `frontend/src/app/api/backup/` are empty folders
**Problem.** Nothing in the repository backs up the database or the uploaded files.
**Why it matters.** C2, a bad migration or a mistaken delete could be unrecoverable.
**Fix.** Confirm the database provider's restore window, add an off-site dump, back up uploads, rehearse once.

```bash
pg_dump "$DATABASE_URL" --format=custom --file="backup-$(date +%F).dump"
```

### H18. A short backend outage signs everyone out
**Severity:** High · **Status:** Confirmed
**Where:** `frontend/src/app/api/auth/[...nextauth]/auth.ts:163-186`
**Problem.** Any refresh failure (network error, 500, restart) marks the session dead.
**Why it matters.** A till can be logged out mid-shift by a redeploy.
**Fix.**

```ts
if (apiRes.status === 401 || apiRes.status === 403) return { ...token, error: 'RefreshAccessTokenError' as const };
if (apiRes.status >= 300 || !data?.data) return token;   // try again later
// in catch: return token;
```

### H19. Development runs against the shared live database
**Severity:** High · **Status:** Confirmed by project notes
**Where:** `backend/.env` (`DATABASE_URL`); `backend/package.json:18,20` (`prisma:setup`, `prisma:reset`)
**Problem.** A local run uses the shared database. `prisma:reset` would wipe it, and local scheduled jobs send
real e-mails and notifications. Two migrations exist there that are not in this repository.
**Why it matters.** One habitual command destroys or messages real data.
**Fix.** A separate database branch for development, and jobs switched on explicitly.

```ts
if (process.env.CRON_ENABLED !== 'true') return;
```

### H20. Vulnerable runtime dependencies
**Severity:** High · **Status:** Confirmed by `npm audit`; exploitability not tested
**Where:** `backend/package.json`, `frontend/package.json` and lockfiles
**Problem.** Reachable at runtime: `multer` (upload denial of service), `proxy-addr` (IP spoofing; the app sets
`trust proxy`), `nodemailer`, `body-parser`, `engine.io`/`ws`; frontend `dompurify` and `ws`. The "critical"
`tar` and `cross-spawn` entries come from install and development tools.
**Why it matters.** Known, public weaknesses.
**Fix.**

```bash
npm audit fix            # in backend/ and frontend/, then run tests
npm i bcrypt@^6 nodemailer@latest   # majors: read their changelogs first
```

---

## 5. Medium

### Security

**M1. No password rules and no spraying limit** · Reported
`backend/src/common/constants/password-rules.constant.ts:20-26`; `component/auth/auth.controller.ts:38-39`.
A one-character password is accepted; login is limited per e-mail only, so one common password can be tried
on every account, and anyone can lock a victim out. *Why:* accounts are guessable.
*Fix:* minimum length and a per-client limit.
```ts
decorators.unshift(MinLength(8));
```

**M2. Account and customer enumeration, unlimited sign-ups** · Confirmed
`auth.controller.ts:60,151,218` ("User not found"); distinct 409s in `registerStudent`.
*Why:* reveals who is a customer; allows fake records. *Fix:* uniform answers plus per-IP limits or CAPTCHA.
```ts
await this.authService.generateResetToken(email);
return res.status(200).json({ message: 'If the account exists, an e-mail was sent.' });
```

**M3. Signing secrets are short** · Confirmed locally; production Unverified
`backend/.env` (JWT secrets), `frontend/.env` (`NEXTAUTH_SECRET`): all under 32 characters.
*Why:* a guessable secret lets someone forge an admin token. *Fix:* rotate and enforce.
```ts
if ((process.env.JWT_SECRET?.length ?? 0) < 32) throw new Error('JWT_SECRET is too short');
```

**M4. The image optimiser fetches from any host** · Confirmed
`frontend/next.config.ts:21-28`. *Why:* outsiders use your server to fetch and resize arbitrary URLs.
*Fix:* list your media host only.
```ts
remotePatterns: [{ protocol: 'https', hostname: 'workspace.bibliosquad.com' }]
```

**M5. API exposure** · Confirmed
`backend/src/main.ts:20,26-75`. Swagger is public in every environment; Swagger and static files are registered
before helmet and the limiter; CORS allows any origin; the limit is 1000 requests per second.
*Why:* a free map of the API and no real throttling. *Fix:*
```ts
const app = await NestFactory.create(AppModule, { cors: { origin: process.env.FRONT_URL } });
app.use(helmet());
if (process.env.ENVIRONMENT === 'development') SwaggerModule.setup('api', app, document);
```

### Configuration and operations

**M6. No environment validation and no `.env.example`** · Reported
`backend/src/common/env/env.ts`; `main.ts:15-16`; `component/newsletter/newsletter.service.ts:743,775,1144`
(`BACKEND_PUBLIC_URL`, undeclared: e-mails would link to localhost); `auth.service.ts:169`.
*Why:* misconfiguration shows up in front of users. *Fix:*
```ts
ConfigModule.forRoot({ validate: (env) => {
  for (const key of REQUIRED) if (!env[key]) throw new Error(`Missing ${key}`);
  return env;
}});
```

**M7. Uploads live on the local disk** · Reported; host Unverified
`backend/src/common/upload/upload-paths.ts:9-11`. *Why:* on an ephemeral host, files vanish at each deploy.
*Fix:* a persistent volume or object storage.
```
UPLOAD_DIR=/data/uploads
```

**M8. No CI, broken lint, thin tests** · Confirmed
`backend/.eslintrc.js` (ignored by ESLint 9); `test:e2e` points to a missing file; 15% line coverage; no
specs for reservation, daily income, analytics, user, audit, notification, portal; no frontend tests.
*Why:* regressions in money and permissions reach production. *Fix:* see the workflow in the appendix.
```js
// backend/eslint.config.mjs
import tseslint from 'typescript-eslint';
export default tseslint.config(...tseslint.configs.recommended);
```

**M9. Start-up, migration and seeding are coupled; no operational hooks** · Reported
`backend/package.json:15`; `src/app.controller.ts:6-9` (health check ignores the database); no
`enableShutdownHooks`; request logs show only duration (`logging.interceptor.ts:14`); no error tracking.
*Why:* a failed seed blocks start-up and outages are noticed by users. *Fix:*
```ts
app.enableShutdownHooks();
@Get('health') async health() { await this.prisma.$queryRaw`SELECT 1`; return { ok: true }; }
```

### Backend and database

**M10. Day boundaries use the server's time zone** · Reported
`pos.utils.ts:242`; `pos-order.service.ts:61`; `reservation.service.ts:727,1097,1281`.
*Why:* on a UTC server, at 00:30 in Tunis an expired card still checks in and credits get yesterday's date.
*Fix:* use the existing Tunis helpers.
```ts
const today = toDateOnly(tunisDayKey());
```

**M11. Monthly series drift** · Reported
`reservation.service.ts:338`. Monthly from 31 January gives 3 March and the 3rd thereafter.
*Why:* bookings land on wrong days. *Fix:* compute each occurrence from the start, clamped to month end.
```ts
const date = clampToMonthEnd(start.getFullYear(), start.getMonth() + i, start.getDate());
```

**M12. Daily income edge cases** · Reported
`pos-session.service.ts:247` (`revenue > 0` drops refund-only sessions); `daily-income.service.ts:84,282`
(editing a note re-splits an old day with today's percentages). *Why:* income is overstated or rewritten.
*Fix:*
```ts
if (revenue !== 0) await this.syncDailyIncome(tx, session);
if (dto.totalIncome !== undefined && dto.totalIncome !== Number(entry.totalIncome)) recomputeShares();
```

**M13. Invoice numbering** · Reported
`pos-invoice.service.ts:217,266,390`. `max + 1` collides under concurrency, and deleting the latest
invoice re-issues its number. *Why:* numbering must be unique and gap-explainable. *Fix:* a locked counter row.
```ts
const [row] = await tx.$queryRaw`UPDATE "InvoiceCounter" SET value = value + 1 WHERE key = ${key} RETURNING value`;
```

**M14. Jobs and state assume one server** · Reported
`newsletter.service.ts:271,1115,1295`; reminder and nudge jobs; sockets and rate limits in memory.
*Why:* two instances (or overlapping deploys) send e-mails twice. *Fix:* claim rows, as announcements do.
```ts
const { count } = await prisma.newsletterRecipient.updateMany({
  where: { id, status: 'PENDING' }, data: { status: 'SENDING' } });
if (!count) return;
```

**M15. Queries outside the transaction client** · Reported
`student-points.service.ts:68`; `daily-income.service.ts:247`. *Why:* each needs a second connection, so a
busy till can exhaust the pool and time out. *Fix:* pass `tx` down.
```ts
await this.getProgramStartedAt(tx);
```

**M16. Unbounded reads** · Reported
`pos-session.service.ts:70`; `credit.service.ts:449`; reservation trend and `scope=all`; subscription
analytics; student `me()` and leaderboard. *Why:* each page load grows with history. *Fix:* aggregate in SQL.
```ts
prisma.posSession.aggregate({ where: { status: 'CLOSED' }, _sum: { expectedCash: true, openingCash: true } });
```

**M17. Migration history differs from the live database** · Partly Confirmed
`backend/prisma/migrations/`: the live database has `20261027000000_pos_settings_opening_cash` and
`20261102030000_perf_indexes`, absent here. *Why:* `prisma migrate dev` may offer to reset the database.
*Fix:* recover the two folders from whoever created them; only ever use `migrate deploy` there.
```bash
npx prisma migrate status
```

### Frontend

**M18. Load failures look like empty data; no error boundaries** · Confirmed (no `error.tsx`/`loading.tsx`)
e.g. `frontend/src/app/[locale]/(private)/audit-log/page.tsx:93`; about 38 of 86 query files have no error
branch. *Why:* a server error reads as "no records". *Fix:*
```tsx
if (isError) return <ErrorState onRetry={refetch} />;   // plus app/[locale]/error.tsx
```

**M19. An extra session request on every API call** · Confirmed
`frontend/src/common/Function/Function.ts:22-40`. `getSession()` runs even when a token is passed, including
inside server proxies. *Why:* doubles request volume; the till polls five queries every 20–30 s. *Fix:*
```ts
if (customToken) header.Authorization = customToken;
else if (withToken) header.Authorization = `Bearer ${(await getSession())?.accessToken}`;
```

**M20. The shared modal is not accessible** · Confirmed
`frontend/src/components/Primitives/Modal/Modal.tsx:50-65`; `contexts/ModalContext.tsx:27-58`: no dialog role,
focus trap, focus return or Escape. *Why:* keyboard and screen-reader users cannot operate most forms. *Fix:*
```tsx
<FloatingFocusManager context={context} modal returnFocus>
  <div ref={refs.setFloating} role="dialog" aria-modal="true" aria-labelledby={titleId} {...getFloatingProps()}>
```

**M21. The till steals keyboard focus** · Reported
`caisse/register/page.tsx:265-300,512-518`. *Why:* buttons cannot be reached by keyboard. *Fix:*
```ts
if ((event.target as HTMLElement).closest('button,a,[role="dialog"]')) return;
```

**M22. Payment pickers can show already-paid items** · Reported
`components/Modals/PosDocumentPickerModal/PosDocumentPickerModal.tsx:68-72,186`: keys like `invoices-picker`
are not matched by checkout's `['invoices']` invalidation. *Why:* a paid document is offered again. *Fix:*
```ts
queryKey: ['invoices', 'picker', debouncedSearch]
```

**M23. Errors appear in raw English; 4xx are retried** · Reported
`frontend/src/lib/pos-api.ts:338-375`; `lib/daily-income-api.ts:118-282`; `providers/QueryProvider.tsx:13-19`.
*Why:* French and Arabic users see English; wasted retries. *Fix:*
```ts
export class ApiError extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
```

**M24. Table rows are mouse-only** · Reported
`components/Organisms/OrganismTable/OrganismTable.tsx:208`. *Why:* keyboard users cannot open records. *Fix:*
```tsx
<tr tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onClickRow?.(row, rowIndex)}>
```

**M25. Pickers silently stop at 100 results** · Reported
`reservations/page.tsx:143-151`; `caisse/invoices/[id]/page.tsx:148`; `caisse/sales/[id]/page.tsx:120`.
*Why:* records become unselectable as data grows. *Fix:* server-side search, or the existing `fetchAllPages`.
```ts
queryFn: () => fetchAllPages(fetchProfessors)
```

**M26. Search sends a request per keystroke** · Reported
`reservations/page.tsx:132`, professors, rooms. *Why:* load and flicker. *Fix:*
```ts
useQuery({ queryKey: ['reservations', useDebounced(search, 300)], queryFn, placeholderData: keepPreviousData });
```

**M27. Translation gaps** · Reported
Hard-coded French in `DatePickerCalendar.tsx:130,141` and `OrganismPosPaymentScreen.tsx:239,397,499`; 42 of 45
Arabic plurals lack `few`. The three locale files have identical key sets. *Why:* mixed-language screens. *Fix:*
```
{count, plural, one {…} two {…} few {# أجهزة} many {…} other {…}}
```

**M28. Nothing handles a deploy while the app is open** · Reported
`frontend/public/sw.js:23,31`; `src/lib/pwa.ts:45`; `prebuild` deletes `.next`. *Why:* a till left open can
fail loading a PDF chunk. *Fix:* prompt to reload.
```ts
navigator.serviceWorker.addEventListener('controllerchange', () => showReloadToast());
```

**M29. Browser calls use a build-time absolute origin** · Reported
`common/StandardApi/api/index.ts:16-18`. *Why:* an unset variable yields `undefined/...`; another hostname
causes CORS errors. *Fix:*
```ts
constructor(apiURL = '') { /* same-origin by default */ }
```

---

## 6. Low

**L1. No security headers on the web app** · Reported · `frontend/next.config.ts`. *Why:* clickjacking and
sniffing protections are missing. *Fix:*
```ts
{ source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] }
```

**L2. E-mail change needs no password** · Reported · `component/student/student.service.ts:283`. *Why:* a stolen
session can take over the account permanently. *Fix:*
```ts
if (!(await bcrypt.compare(dto.currentPassword, user.password))) throw new UnauthorizedException();
```

**L3. Invitation QR tokens never expire** · Reported · `student.service.ts:163-260`; `credit.service.ts:414`.
*Why:* a photographed code stays usable. *Fix:*
```ts
data: { inviteToken: randomUUID(), inviteExpiresAt: addDays(new Date(), 7) }
```

**L4. A deleted professor's pending invitation still works** · Reported · `professor.service.ts:218`.
*Why:* an account can be activated for a removed teacher (their data stays blocked). *Fix:*
```ts
await tx.emailActivationToken.deleteMany({ where: { user: { professorId: id } } });
```

**L5. Very long sessions** · Confirmed · `auth.ts:14,40` (staff idle 30 days on shared till PCs; 10-year
maximum). *Why:* an unattended PC stays signed in. *Fix:*
```ts
const STAFF_IDLE_TIMEOUT_SECONDS = 12 * 60 * 60;
```

**L6. Inconsistent time zone settings in the web app** · Reported · `RouteProviders.tsx:30` (`Europe/Paris`),
`i18n/request.ts:15` (`"TN"`, not a valid zone). *Why:* dates can shift. *Fix:*
```ts
timeZone: 'Africa/Tunis'
```

**L7. Charts are bundled eagerly** · Reported · subscription, daily-income and product analytics screens.
*Why:* slower first load. *Fix:*
```ts
const Chart = dynamic(() => import('./Chart'), { ssr: false });
```

**L8. Dead code** · Reported · `app/api/auth/refresh.ts`, `logout.ts` (never routed); `CreditPaymentFormModal`,
`OrganismFileUploader`, `ColorPicker`, `Stepper`, `Radio`, `RoleGate`, `useMediaQuery`; unused soft-delete
helpers in `backend/src/prisma/prisma.service.ts`; empty `frontend/à`; empty backup folders.
*Why:* misleads readers. *Fix:* delete after a search confirms no import.
```bash
git rm "frontend/src/app/api/auth/refresh.ts" "frontend/src/app/api/auth/logout.ts"
```

**L9. Unused or mismatched dependencies** · Reported · frontend `@eslint/eslintrc`, `eslint-plugin-prettier`,
`eslint-plugin-sort-imports-es6-autofix`, `react-colorful`; backend `ts-loader`, `source-map-support`,
`supertest`; `eslint-config-next` 16.3.4 against Next 16.4.6; Node types 22/26 against `.nvmrc` 24.
*Why:* noise and surprising upgrades. *Fix:*
```json
"engines": { "node": ">=24 <25" }
```

**L10. Contrast and right-to-left** · Reported (estimate) · `text-gray-400` used 152 times (about 3:1);
physical `left/right` classes in product analytics, newsletter editor, toast. *Why:* legibility and Arabic
layout. *Fix:*
```tsx
className="text-gray-500 text-start ps-3"
```

**L11. Repository hygiene and stale documentation** · Reported · `README.md:7,75,108` (says admin-only,
Next 15); `backend/README.md:18`; tracked uploads under `backend/public/`; `frontend/.tsupgrader/`.
*Why:* onboarding confusion. *Fix:*
```
# .gitignore
backend/public/uploads/
```

**L12. Frontend lint errors** · Confirmed · 12 errors: set-state-in-effect in `espace/profil/page.tsx:104`,
`settings/page.tsx:605`, `student-space/[id]/page.tsx:90`, two QR components; refs read during render in
`hooks/useHidScanner.ts:98`. *Why:* possible extra renders and stale values; blocks a clean CI. *Fix:*
```ts
// derive during render instead of copying into state
const draft = edited ?? settings;
```

---

## 7. Bugs and runtime failures

Likely to be seen in real use, most costly first:

| Symptom | Finding |
|---|---|
| Refund or payment applied twice | H6 |
| Same sale recorded twice after a network hiccup | H7 |
| Room double-booked | H8 |
| Session totals missing a sale; two sessions open | H9 |
| Refund returns less than paid; invoice still shows paid | H10 |
| Debt off by millimes, or exact payment refused | H11, H12 |
| Reminder "sent" but never delivered | H15 |
| Everyone logged out after a restart | H18 |
| Expired pass accepted just after midnight | M10 |
| Monthly booking jumps to the 3rd | M11 |
| Paid invoice offered again at the till | M22 |
| Blank list where the server actually failed | M18 |

## 8. Performance bottlenecks

1. **Reads that grow with history** (M16): session list, client filters, reservation trends, leaderboard.
2. **Connection pool starvation** under concurrent sales (M15).
3. **Doubled requests** from `getSession()` plus frequent polling at the till although a socket exists (M19).
4. **Request-per-keystroke search** and tables that blank while typing (M26).
5. **Eager charting libraries** (L7) and 65 of 68 pages rendered client-side.
6. **Sending inside a web request**: announcements push to every phone before answering
   (`component/announcement/announcement.service.ts`); beyond a few hundred recipients, move to a job.
7. **Single-instance design** (M14) caps horizontal scaling.

## 9. Architectural weaknesses

- **No single settlement service.** `pos-order.create` and `createOnCredit` repeat payment logic; this is the
  root of H10 and H11.
- **Very large units:** backend student, reservation, newsletter, subscription and order services (1,100–1,800
  lines); frontend `pos-api.ts` (1,226), `pos-documents-pdf.ts` (1,206), `recycle-bin/page.tsx` (1,163),
  `OrganismTable.tsx` (1,151), `calendar/page.tsx` (1,091).
- **Duplicated plumbing:** 86 of 96 Next route handlers repeat the same proxy; controllers repeat
  `@Res()` + try/catch; three pagination response shapes; rounding and "today" helpers differ between modules.
- **Rules in application code only.** Overlaps, single open session and unique-among-live-rows are not
  enforced by the database.
- **In-process state** for sockets, limits and job locks.
- **Untyped query keys** let invalidation silently miss (M22).

```ts
// one proxy helper instead of ~86 copies
export const GET = (req: NextRequest) => proxy(req, '/backoffice/rooms/list');

// one source for query keys
export const keys = { invoices: (q = '') => ['invoices', q] as const };
```

## 10. Recommended improvements

1. Treat money as `Prisma.Decimal` with 3 decimals everywhere, in one settlement service with row locks and
   idempotency keys.
2. Move invariants into the database (exclusion constraint, partial unique indexes, `Restrict` on history).
3. Add CI: lint, type-check, tests, build, `npm audit`. Require it before deploy.
4. Write tests first for permissions (every role against every route) and money paths.
5. Add structured logging, error tracking, an uptime check and tested backups.
6. Separate development data from production, and migrations from application start-up.
7. Standardise errors (`ApiError` codes translated in the UI) and add error boundaries.
8. Make modals, tables and the till usable by keyboard.

---

## 11. Health assessment

| Area | Grade | Why |
|---|---|---|
| Architecture | B− | Clear module boundaries and a consistent proxy layer; oversized services and duplication |
| Security | D+ | Good role discipline and token hygiene, undermined by C1, H1, H2, H5 |
| Backend correctness | C− | Core flows transactional; concurrency, refund and rounding gaps in money paths |
| Database | C | Sensible schema; invariants not enforced, 2-decimal money, drifted history |
| Frontend | B− | Strict typing and good i18n coverage; weak error states and accessibility |
| Code quality | B− | Readable and commented; large files, 15% test coverage, backend lint broken |
| DevOps | D | No CI, backups, env validation or safe deploy; development on live data |

**Overall: C−.** The product is feature-rich and the code is generally disciplined. The gaps are concentrated
and fixable: authentication guard, deploy safety, money concurrency and operations.

## 12. Remediation roadmap

Effort figures are rough estimates for one developer.

### Phase 0: today (about 1 day)
- [ ] Take a manual database backup (H17).
- [ ] Fix the JWT guard and add its tests (C1).
- [ ] Take destructive and demo seeders out of `start:deploy`; verify the `Seeder` rows (C2, H4).
- [ ] Disable any demo accounts; check who can see the repository (H4, H5).

### Phase 1: this week (3–5 days)
- [ ] Revoke sessions on password and role changes (H3).
- [ ] Block SVG and filter uploads; move helmet first; hide Swagger (H2, M5).
- [ ] Decide and fix e-mail account linking (H1).
- [ ] Log server errors and stop returning internals (H16).
- [ ] Keep users signed in through outages (H18).
- [ ] `npm audit fix`; rotate short secrets; restrict the image optimiser (H20, M3, M4).
- [ ] Separate development database (H19).

### Phase 2: next 2–4 weeks (2–3 weeks)
- [ ] Row locks, conditional updates and idempotency for payments, refunds and sessions (H6, H7, H9).
- [ ] Correct refunds and the credit path, with tests (H10, H11, H13).
- [ ] Migrations: 3-decimal money, booking exclusion, restrict deletes (H8, H12, H14).
- [ ] Automated backups with a restore rehearsal (H17).
- [ ] CI with lint and tests; env validation (M6, M8).
- [ ] E-mail failure handling, time zones, invoice numbering (H15, M10, M13).

### Phase 3: next 1–3 months
- [ ] Settlement service; split large files; one proxy helper and key factory.
- [ ] Accessibility and error states (M18, M20, M21, M24).
- [ ] Query aggregation and job claiming (M14–M16).
- [ ] Remaining Low items and git history cleanup (H5).

## 13. Appendix

### Not verified
Production server and proxy settings; whether uploads share the app's domain; production secrets and
environment; repository visibility; database provider backups; whether demo seeders ran; encoded path
traversal on individual proxy routes.

### Example CI workflow (`.github/workflows/ci.yml`, untested)
```yaml
name: ci
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    strategy: { matrix: { app: [backend, frontend] } }
    defaults: { run: { working-directory: "${{ matrix.app }}" } }
    env: { DATABASE_URL: postgresql://x:x@localhost:5432/x }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci
      - run: npm run lint        # backend: after adding a flat config
      - run: npx tsc --noEmit
      - if: matrix.app == 'backend'
        run: npm test
      - run: npm run build
```

### Example backend image (untested)
```dockerfile
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y openssl
WORKDIR /app
COPY . .
RUN DATABASE_URL=postgresql://x:x@localhost/x npm ci && npm run build
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
CMD ["node", "dist/main"]
# release step, run separately: node scripts/migrate-deploy.mjs
```
Add a `.dockerignore` with `node_modules`, `.env*`, `dist`, `.next`.
