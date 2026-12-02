# Messages (pop-ups) Implementation Plan

> Executed natively (superpowers:executing-plans), as chosen for Annonces.

**Spec:** `docs/superpowers/specs/2026-12-02-messages-popup-design.md`

## Global Constraints
- Admin endpoints ADMIN only; student endpoint STUDENT only; a student only ever receives messages addressed to all or to their own client id.
- Body is sanitized server-side before saving; the app renders that stored HTML.
- Tunis wall-clock times; start ≥ now + 5 min when scheduled; end ≥ start + 1 h and ≤ start + 180 days.
- Migration applied only after the user approves. No commits unless asked.

## Review Focus
- A SELECTED message never reaches another student. (Task 1 test on `isAddressedTo`)
- End before start, end in the past, end too far away → 400. (Task 1 tests)
- A body of only `<p><br></p>` or a `<script>` → refused or stripped. (Task 1 tests)
- Withdrawn or ended messages disappear from the app within the refresh interval.
- "Ne plus afficher" survives page changes and reloads for 7 days, then the message returns if still live.

### Task 1: Rules (tests first)
`backend/src/component/in-app-message/in-app-message.rules.ts` (+ spec); `parseTunisWallClock` moved into `tunis-time.ts` and reused by `parseScheduledFor`.
- `IN_APP_TITLE_MAX = 80`, `IN_APP_BODY_MAX = 20000`, `IN_APP_DEFAULT_DAYS = 14`, `IN_APP_MAX_DAYS = 180`
- `resolveMessageWindow({ startsFor?, endsFor }, now) → { startsAt, endsAt }`
- `cleanMessageBody(html) → string` (sanitize; throw if no text and no image; throw if too long)
- `messageState(row, now) → 'SCHEDULED' | 'LIVE' | 'ENDED'`
- `isAddressedTo(row, clientId) → boolean`

### Task 2: Model + migration SQL
`InAppMessage` model (+ `User.inAppMessagesCreated`), indexes `(startsAt)`, `(endsAt)`; SQL generated with migrate diff; not applied.

### Task 3: Server
`in-app-message.service.ts`, `.controller.ts` (backoffice + student controllers), `.module.ts`, DTOs; app.module import.
- `list(tab, pagination)`, `audience(search)`, `create(adminId, dto)`, `withdraw(adminId, id)` (409 when already ended), `activeFor(userId)`.

### Task 4: Admin page `/messages`
Routes / route-access / navigation (admin, icon message-like), API proxies, `in-app-message-api.ts`, page with title, NewsletterBodyEditor, audience (picker reused with a fetcher prop), start (now / programmer + DateTimeField), end (DateTimeField, default +14 d), preview, tabs list with Retirer; locales fr/en/ar.

### Task 5: Student pop-up
`EspaceMessagePopup.tsx` in EspaceShell: query `student/messages/active` (5 min + focus), pathname-based re-open, ✕ / "Ne plus afficher" (7 days, localStorage), sanitized HTML rendered in a scrollable body; locales.

### Task 6: Checks
Backend tsc + jest, frontend tsc + eslint, ICU parse check, reviewer, then ask about the migration.
