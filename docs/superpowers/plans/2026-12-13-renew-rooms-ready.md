# Pass renewal, order ready, room booking: build plan

**Spec:** `docs/superpowers/specs/2026-12-13-renew-rooms-ready-design.md` (approved 13 December 2026, with its one migration)

**How:** built in the main session, test first, no commits unless the owner asks, one independent review at the end.

## Constraints

- Shared Neon database: only `prisma migrate deploy`, only the migration below. No write paths exercised against it while checking.
- `locales/*/common.json` are edited as text. Every new text in fr, en and ar.
- All dates are Tunis calendar days; `Subscription` dates are UTC midnight `@db.Date`.

## 1. Database

Migration `20261213010000_renew_rooms_ready`, additive only:
- `Subscription.endingSoonNotifiedAt`, `Subscription.lastDayNotifiedAt`
- `SaleOrder.readyAt`
- `Room.studentBookable` (default false)
- `Reservation.clientId` (index, set null on delete), `Reservation.saleOrderId` (unique, set null on delete)
- `ENotificationType`: `STUDENT_PASS_ENDING`, `STUDENT_ORDER_READY`, `STUDENT_ROOM_BOOKED` (staff bell), `STUDENT_ROOM_CHANGED` (student inbox)

## 2. Pass renewal

- `student/student-pass-today.ts`, pure: `currentPass` (ACTIVE, start <= today <= end, latest end), `nextPass` (ACTIVE, start > today, earliest), `renewalStart(pass, next, today)` (null for a day pass, outside the last 7 days, or when a next pass exists).
- `StudentService.me()` returns the current pass, else the latest one that already started, plus `nextPass` and `canRenew`.
- `enter()` / `applyPass()` follow the same rule. With a current pass, only a renewal is possible and it starts the day after. With no current pass but a paid one to come, a pass that would overlap it is refused.
- Timed day passes are not offered as a renewal: their hours only make sense today.
- `student/pass-ending.service.ts` + `.cron.ts`: every 10 minutes from 10:00 to 21:50 Tunis. Claim the date column first, then send. Skips day passes, passes activated today, and anyone with an active pass ending later.
- `pos-subscription.service.ts`: the J-1 e-mail skips the same people.
- Frontend: button and "next pass" line on the home ticket; `/espace/enter` handles renewal with the same pass first and marked.

Tests: current/next/renewal dates, one request a day, overlap refused, reminder sent once, skipped when renewed, e-mail skipped when renewed.

## 3. Order ready

- `PosSaleOrderService.markReady(id)`: only `ESPACE_BUVETTE`, CONFIRMED, unpaid. `updateMany` on `readyAt: null` decides who sends the push. `POST pos/sale-orders/:id/ready`.
- `listPendingBuvetteOrders` returns `readyAt`; the student page refreshes while an order waits.
- Button in the till picker and on the order page.

Tests: second tap sends nothing; refused for other orders.

## 4. Room booking

- `reservation/room-order.ts`, functions taking the open transaction, shared by the till, sale orders and reservations:
  - `syncRoomPayment(tx, saleOrderIds)`: paid when `amountPaid >= total`; a refunded order whose booking is already cancelled is cancelled too.
  - `cancelRoomOrder(tx, saleOrderId)`: cancels an untouched order; leaves a fully paid one for a refund; refuses a part-paid or posted-invoice one.
  - `updateRoomOrder(tx, ...)`: rewrites the line; the amount only if nothing is paid and no invoice exists.
- `student/student-room.rules.ts`, pure: hourly slots from a day's ranges (past midnight included), contiguous check, limits.
- `student/student-room.service.ts` + controller: `GET student/rooms`, `GET student/rooms/:id/slots?date=`, `POST student/rooms/book` `{roomId, date, startAt, hours}`, `POST student/rooms/bookings/:id/cancel`.
- Limits: 1 to 4 slots, 14 days ahead, 2 coming bookings, none while a past booking is unpaid, cancel until 2 hours before if unpaid.
- Order note `ESPACE_ROOM` (reserved marker).
- `ReservationService`: the client in every read; student bookings refuse hand payment and a professor; moving and cancelling follow the order; the student is told.
- Frontend: home card, `/espace/rooms`, room switch, student name wherever a professor's shows, till caption, bell and inbox texts.

Tests: slots, limits, double booking, pay/refund/cancel staying in step, staff rules.

## 5. Checks

Backend tests and types, frontend types and lint, production build, then each new screen on phone and laptop, French and Arabic, light and dark, through temporary preview pages that are deleted afterwards.
