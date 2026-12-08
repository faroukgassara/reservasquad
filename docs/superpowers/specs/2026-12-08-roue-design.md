# Spin wheel (roue) in the student space

Small design, 2026-12-08. Approved by the user on 2026-12-08.

## What was asked

A wheel students can spin. The admin configures what is on it and how often each result comes up.
3 free spins every 24 h; after that the student sees how long to wait, or pays 1 point per spin.

## Approach

Mirror the présence rewards: one admin settings row, prizes handed out through the existing
reward paths. The server draws the result; the screen only animates to it, so a student cannot
choose their prize.

Rejected: drawing on the phone (can be cheated); settings in code (not configurable).

## Rules

- Each slice: label, type, percentage. Types: nothing, points (amount), buvette item, pass.
- Percentages must total 100.
- Free spins: the 24 h clock starts at the first of the 3; all 3 come back together.
- Paid spin: 1 point, taken from the balance and recorded in the points history. No daily cap.
- Free-spin count (3) and price (1 point) are settings too.
- Buvette prize: creates an order already paid, for staff to hand over; stock is taken.
- Pass prize: creates a pass to apply, as présence rewards do.
- Buvette item out of stock or product removed: that slice's draw gives "nothing".

## Screens

- Student: a "Roue de la chance" card on the home page opens the wheel. Button shows free spins left; once used up,
  "Prochains tours gratuits dans 23h15" and "Tourner pour 1 point". Result shown after the spin.
- Slices are drawn equal in size, whatever their percentage.
- Admin: a section in Paramètres: on/off, slices, free spins, price, and the average cost in DT
  of one spin next to what 1 point is worth (0.02 DT).

## Data

Two new tables (wheel settings, spin history) and new points-history reasons.
Needs a migration on the shared database: ask before applying it.
