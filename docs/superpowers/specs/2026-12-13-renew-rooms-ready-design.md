# Pass renewal, order ready, room booking: design

Three student-space features picked by the owner on 13 December 2026. Built in this order, each usable on its own.

## Why

- **Renewal**: of 248 passes of a week or more that ended, 112 were followed by another within two weeks. The only automatic warning is an e-mail the day before, and the app refuses a new pass while one is active.
- **Order ready**: after ordering from the phone, a student has no way to know when to come to the buvette.
- **Rooms**: the two rooms were each booked about 2 hours a day over 30 days, out of 16 open hours.

## 1. Renew my pass

**Student**
- Two phone notifications: 3 days before the last day, and on the last day. Sent at 10:00 Tunis time. They also land in the in-app inbox.
- The home page pass shows **Renouveler** during the last 7 days of the pass.
- It opens the pass list with the same pass already chosen. The student confirms and gets the usual QR for the till.
- The new pass starts the day after the current one ends, so no paid day is lost.
- Once paid, the home page keeps showing the current pass, plus a line "Next pass: 30 days, from 18 Dec".

**Rules**
- Only for passes longer than one day. Day passes get no reminder and no button.
- One next pass at a time. No reminder is sent once the next pass is paid.
- A renewal request lasts for the day, like today's pass requests; the student can ask again the next day.
- The price is the product's current price.
- Packs (Bronze, Silver, Gold) are not sold in the app today. Their holders get the reminder and can choose any pass the app sells.
- The e-mail the day before stays as it is, but is not sent to someone who already renewed.
- Every place that reads "the student's pass" (home, card, entrance, offline card, rewards) must use the one valid **today**, not the one ending last. Without this, a paid renewal would replace the current card with one that has not started.
- Once paid, a pass asked for in the app that starts the day after another ends is recorded as its renewal, like one made at the till: the till stops offering to renew or remind, and the renewal rate counts it.

## 2. Order ready

**Staff**: an unpaid app order gets a **Prête** button in the till's order list and on the order's page.

**Student**: one notification, "Votre commande S0042 est prête", and the order on the buvette page changes from "En préparation" to "Prête".

**Rules**
- Only buvette orders placed from the app. Tapping twice sends one notification.
- The button is optional: an order can be paid without it, and leaves the list once paid, as today.

## 3. Book a room with friends

**Owner**: each room gets a switch, **Students can book this room**. It is off at first, so nothing opens until the owner turns it on.

**Student** (simplified at the owner's request, 13 December): a **Book a room with friends** card on the home page opens one page.
1. Choose the room.
2. Choose the day (today by default), then tap one or more free one-hour slots in a row. Taken slots are greyed out, with no names.
3. Tap **Réserver · 30 DT**. The order is placed and the room is reserved at once.

The same page shows the student's coming bookings, each with a cancel button.

**Rules** (checked in the background; the student only sees a message if one applies)
- 1 to 4 slots in a row, up to 14 days ahead, inside the opening hours of that day.
- At most 2 coming bookings per student, and none while an earlier booking is unpaid.
- Price: the room's hourly price, for the group. No pass is needed.
- The student can cancel until 2 hours before, if nothing is paid yet, not even a deposit. After that they ask the staff. The page shows what is left to pay.

**Payment**
- Booking creates an order "Salle 1, 18 Dec, 14:00 to 16:00" that the till already knows how to collect. Paying it marks the booking paid; refunding it marks it unpaid again.
- It earns points like any other purchase at the till.
- Putting it on the client's account counts as paid. Cancelling the booking then takes the debt off the account; if part of it was already repaid, that repayment is undone first.
- A deposit is refunded at the till before the booking can be cancelled. A paid booking that staff cancel is refunded at the till, which closes its order.
- With a posted invoice, the price cannot change and the booking cannot be cancelled: the invoice is handled first.
- A paid booking cannot be deleted for good before its refund.
- For these bookings, "mark as paid" in the reservations list is replaced by the till, so the money is never counted twice.

**Staff**
- They are notified of each booking. It appears in the calendar and reservations with the student's name in place of a professor's.
- If staff move or cancel it, the student is told. Cancelling either the booking or its unpaid order cancels both.
- Moving an unpaid booking updates its order. Moving a paid one leaves the amount alone; staff settle any difference at the till.
- The price stays when a booking only moves (same room, same teacher, as long), for teachers' bookings too: a price typed by staff is not replaced by the calculated one.
- The staff form accepts a booking that runs past midnight (ending at 06:00 at the latest).
- The product report shows a room's bookings as one line: the room, at its hourly price.
- Two people can never hold the same room at the same time: the database rule that protects professors' bookings covers these too.

## Database change

One migration. It only adds; it changes and removes nothing.
- `Subscription`: two dates, one for each reminder sent.
- `SaleOrder`: `readyAt`.
- `Room`: `studentBookable`, off by default.
- `Reservation`: the student and their order.
- New notification types: pass ending, order ready, room booked, room changed.

## Approaches considered

**Room payment**
1. **Through the till, as an order** (chosen): the money is in the till session, and staff use a screen they know.
2. Staff mark it paid by hand, as for professors: less work, but the money is not in the till session.
3. Online payment: needs a payment provider and a contract.

**Which rooms**: a switch per room (chosen) instead of opening both at once, because students may be studying there between lessons.

**Renewal**: a next pass that waits its turn (chosen) instead of extending the current pass, so every sale keeps its own number, price and invoice.

## Not included

- Online payment.
- Automatic cancelling of no-shows: staff cancel by hand.
- Number of people, sharing or inviting friends, reminders before a booking, and repeating bookings.
- Booking changes by the student: they cancel and book again.

## Failure handling

- A phone without notifications still gets everything in the in-app inbox.
- A reminder missed because the server was off is sent later the same day, never twice.
- If a slot is taken while the student is choosing, they are told and the free times refresh.
- All texts exist in French, English and Arabic, and the pages work right to left.

## Checks

- Automated tests for the renewal dates, the "valid today" rule, one-time reminders, booking limits, opening hours past midnight, double booking, and payment, refund and cancel keeping the booking and its order in step.
- Database tests on a throwaway local database: a booking through payment, account, refund and cancel, two requests at the same moment, and the app renewal.
- A look at each new screen on phone and laptop, in French and Arabic, light and dark.
