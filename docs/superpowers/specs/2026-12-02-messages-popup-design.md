# Messages: pop-up information in the student app

## Why
Admins need to share longer information (opening hours, rules, events) that students can't miss:
a pop-up in the student app, shown on every page until the student puts it off or it ends.

## Goals
- Admin writes a title + rich content (bold, lists, links, images), for all students or chosen clients.
- Published now or at a chosen Tunis date and time; ends at an end date (default start + 14 days, max 6 months).
- "Retirer" stops it at once. Admin list: En ligne / Programmés / Terminés.
- Student app: pop-up on every page. ✕ closes it until the next page; "Ne plus afficher" hides it on
  that phone for 7 days. Newest first, one at a time.

## Non-goals
Read counts, editing (remove and recreate), phone notification, per-account snooze.

## Approaches considered
- **Live query, no job (chosen):** a message is live when start ≤ now < end and not withdrawn;
  scheduling is just a future start. Nothing to keep in sync.
- A job that switches messages on and off: more moving parts, same result.

## Design
- Model `InAppMessage`: title, body (sanitized HTML), audience (ALL | SELECTED, reusing
  `EAnnouncementAudience`), targetClientIds, startsAt, endsAt, withdrawnAt?, createdById, createdAt.
- Body cleaned with the newsletter's `sanitizeNewsletterBody`; empty content (no text, no image) refused.
- Times: "YYYY-MM-DDTHH:mm" Tunis wall clock, as Annonces; a scheduled start must be ≥ 5 min ahead;
  the end must be ≥ 1 hour after the start and ≤ 180 days after it.
- Admin: `backoffice/in-app-messages` (ADMIN): list by tab, audience search (all active student
  accounts), create, withdraw. Audit log on create and withdraw.
- Student: `student/messages/active` (STUDENT): live messages for this client, newest first.
- Student app: EspaceShell fetches every 5 min and on focus; the pop-up re-opens on each page change
  unless snoozed in localStorage (`espace-message-snooze-<id>` = until timestamp).
