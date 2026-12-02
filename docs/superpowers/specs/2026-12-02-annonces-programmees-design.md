# Annonces programmées: scheduled one-time announcements

Extends `2026-12-02-annonces-design.md`.

## Why
Admins want to prepare quick news ahead of time ("Buvette fermée demain", sent at 8:00) instead
of having to be at the computer at that moment.

## Goals
- One-time scheduling: a date and time (Tunis), from 5 minutes ahead up to 60 days ahead.
- An "À venir" list where each planned announcement can be cancelled until it goes out.
- A planned announcement goes out exactly once, even if job runs overlap or the server restarts.

## Non-goals
- Repeating announcements, editing a planned one (cancel and create again).

## Approaches considered
- **Same `Announcement` table with a status and a send time, sent by a job every minute (chosen).**
  Survives restarts and reuses the send code and history.
- In-memory timers: lost on every restart.
- A separate table for planned ones: duplicates the existing table.

## Design
- `Announcement` gains `status` (SCHEDULED | SENDING | SENT | CANCELLED, default SENT),
  `scheduledAt DateTime?`, `sentAt DateTime?`, `targetClientIds String[]` (SELECTED only; cleared
  once sent or cancelled), `cancelledAt DateTime?`. Existing rows: status SENT, `sentAt = createdAt`.
- Page: "Envoyer maintenant / Programmer". Programmer adds a date and time field (Tunis wall clock),
  and the main button becomes "Programmer" with its own confirmation. The "À venir" section above
  History lists SCHEDULED rows (time, title, message, audience) with "Annuler". History lists
  SENDING/SENT rows by send time; CANCELLED rows are not shown.
- Job: `@Cron` every minute. It claims each due row with a conditional update
  SCHEDULED → SENDING, then resolves recipients at that moment (same rules as an immediate send),
  sends, and saves the counts with SENT and `sentAt`. A due row with nobody reachable is still SENT,
  with zeros.
- Audit log for scheduling, cancelling, and the send.
- One migration; applied only after the user says yes.
