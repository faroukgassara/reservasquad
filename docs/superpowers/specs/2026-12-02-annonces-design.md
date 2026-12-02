# Annonces: custom push notifications from the administration

## Why
Admins want to send quick news ("Wi-Fi coupé ce matin", "Buvette fermée à 18h") to one client,
several, or all of them, as phone notifications that arrive even when the app is closed.

## Goals
- Admin writes a short notification and sends it right away.
- Audience: all reachable clients, or clients picked by name.
- Admin sees how many clients and phones will get it before sending.
- Admin can send a test to their own phone first.
- History of what was sent, by whom, and how many it reached.

## Non-goals
- Email newsletters, images, scheduling for later, a student inbox in the app.
  (A student inbox can be added later on top of the history table.)

## Anti-goals
- A send must never reach clients who weren't selected.
- A failing phone must never stop the others or fail the whole send.

## Approaches considered
- **A. "Annonces" admin page, push only, with history (chosen).** Covers one, many and all;
  the history records what was sent.
- B. A plus a "Messages" inbox in the student app. Twice the work; quick news loses value fast.
- C. A button on each client page. No "many/all", no history.

## Design (A)
**Who:** admins only (same as Réclamations). New sidebar item "Annonces".

**Form**
- Title (required, 60 characters max) and message (required, 180 max), with counters.
- "Page ouverte au clic": Accueil, Classement, Buvette, Jeux, Parrainage, Réclamation, Profil
  (paths under `/espace`, chosen from this fixed list only).
- Live preview of how the notification looks on a phone.
- Audience: **Tous les clients joignables** or **Clients choisis**. The picker searches clients
  by name or phone and lists only reachable ones: an active account with at least one
  phone that has notifications on.
- Shows "Atteindra N clients (M appareils)" for the current audience.
- **Envoyer à moi**: sends the same text to the admin's own phones. If the admin has none, the
  page offers "Activer les notifications sur cet appareil" (same flow as the student profile).
- **Envoyer**: confirmation modal, "Envoyer à N clients ?". Then sends and shows the result
  ("Envoyée à N clients · X appareils · Y échecs").

**History** (under the form, newest first, paged): date, sender, title, message, audience
("Tous" or "N clients choisis"), clients reached, phones reached, failures.

## Backend
- New table `Announcement`: id, title, body, url, audience (ALL | SELECTED), targetCount,
  clientsReached, devicesSent, devicesFailed, createdById → User, createdAt. Selected client ids
  are not stored, only the count. Needs one migration, applied only after the user approves it.
- `backoffice/announcements`, ADMIN only:
  - `GET` history (paginated)
  - `GET audience?search=` reachable clients for the picker, plus reachable totals
  - `POST test`
  - `POST` send
- Sending resolves the recipients on the server: reachable clients, intersected with the
  selected ids when the audience is SELECTED. It sends through `PushService.sendToUser`, a few at a
  time, waits for the results, then saves the history row and an audit-log entry.
- Tag `announcement-<id>`, so a resend doesn't stack.

## Left to the builder
Exact page layout (follow the Réclamations page), concurrency number, picker UI details.
