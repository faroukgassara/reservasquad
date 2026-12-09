# Biblio Squad: UI/UX and design audit

Date: 8 December 2026. Scope: the whole frontend (about 70 screens: back office, till, student space, teacher portal, public pages). Nothing in the app was changed for this audit.

## How it was checked, and what was not

| Area | Code read | Seen on screen |
|---|---|---|
| Student space (12 pages) | Yes | Yes: measured at 375, 768, 1024 and 1440 px, dark theme |
| Public menu and pass page | Yes | Phone width only |
| Login, register, forgot, reset, activate | Yes | No (the browser was signed in) |
| Back office, till, teacher portal | Yes | **No** (by your choice: code only) |

Not done: real screen-reader testing, real touch devices, Arabic and light theme on screen. Items that need eyes to confirm say **(check on screen)**. Items marked **✔** I re-checked in the code myself; the others come from the review passes and cite their file.

Paths are relative to `frontend/src`. `private/` means `app/[locale]/(private)/`.

---

## 1. Overall assessment

**The app looks coherent on the surface and is weak underneath.** The visual identity, table-to-card layouts and loading states are good. The problems that matter are in a few shared components, in confirmations around money and irreversible actions, and in dark mode.

| Dimension | Score /10 | In one line |
|---|---|---|
| Visual identity | 7 | Clear brand, consistent navy and red, good student home |
| Layout and responsive | 7 | No page-level horizontal scroll on the student pages; calendar and document editor are weak on small screens |
| Consistency | 4 | 21 radius values, 135 hand-written card shells, 165 raw buttons beside 297 `Button`s |
| Usability | 5 | Several traps and unclear confirmations |
| Accessibility | 3 | Dialogs, form labels, icons and keyboard use fail across the app |
| Dark mode | 4 | Some surfaces turn light; some text is invisible |
| Translation (fr/en/ar) | 6 | Message files complete, but many strings are hard-coded outside them |

**Totals:** 4 critical, 41 high, 36 medium and 5 low issues (86 in all).

**Biggest payoff:** five shared components (`Input`, `Modal`, `Icon`, `ConfirmationModal`, `OrganismTable`) cause a large share of the issues. Fixing them once fixes dozens of screens.

### Most problematic pages

| Rank | Page | Why |
|---|---|---|
| 1 | Till register (`/caisse/register`) | Focus stealing, one-tap cart wipe, mirrored keypad in Arabic, untranslated payment screen |
| 2 | Calendar | Touch and keyboard access, drag with no undo, unreadable on phones |
| 3 | Subscription detail | "Renew" trap that needs a reload |
| 4 | Newsletter editor | Can send an old saved version |
| 5 | Reservations | Unreadable cancel dialog, bulk delete of hidden rows |
| 6 | Activate / forgot / reset password | Visible password, students sent to the staff login |
| 7 | Sales analytics | French only, broken dark mode, duplicated controls |

### Keep these

- Idempotent sales with clear duplicate and no-response messages; per-session saved cart.
- Closed-till opening card and guided cash count.
- Tables that become cards on small screens, with 44 px actions; accessible pagination.
- Global load-error banner with retry; calendar and home skeletons.
- Reservation conflict check with alternative rooms and price preview.
- Reduced-motion handling and QR-first access card in the student space.
- Push and announcement composers: preview, confirmation, clear empty states.

---

## 2. Critical issues

**Status, 8 December 2026:** C-01 to C-04 are fixed (not committed). The descriptions below record how the app behaved at audit time.

### C-01 · Account activation: password fields ✔
- **Problem:** both fields pass `isPassword` without `type`, so the new password shows in clear text (`app/[locale]/(public)/activate/[token]/page.tsx:71-91`).
- **Why:** anyone nearby in a study space can read it.
- **Fix:** set the password type, or make `isPassword` imply it.
- **Look:** masked field with an eye button.

### C-02 · Newsletter editor: Send and Test ✔
- **Problem:** both send only the newsletter's id, without saving the form first (`private/settings/newsletters/[id]/page.tsx:254-278`), while preview and recipient count show the unsaved edits.
- **Why:** an old subject, text or audience can be mailed, with no way back.
- **Fix:** save before sending, or disable both while there are unsaved changes.
- **Look:** "Unsaved changes" bar; a confirmation listing subject, audience and count.

### C-03 · Subscription detail: "Renew" on a new record ✔
- **Problem:** a new subscription counts as active, so "Renew" is shown. Its dialog has no subscription to render, leaving a dimmed screen with nothing to close (`private/caisse/subscriptions/[id]/page.tsx:177,357,448`).
- **Why:** only a reload escapes, and the typed form is lost.
- **Fix:** show "Renew" only for an existing subscription; make every overlay dismissible.
- **Look:** a new record shows only Save and Cancel.

### C-04 · Reservations and invoices: cancel dialogs ✔
- **Problem:** both buttons read **"Annuler"**; the reservation dialog also asks to *delete* (`private/reservations/page.tsx:606-615`, `private/caisse/invoices/[id]/page.tsx:285-311`).
- **Why:** staff cannot tell which button cancels the booking or invoice.
- **Fix:** "Annuler la réservation" / "Retour", with matching text.
- **Look:** red confirm button; room, time and name (or number and amount) in the body.

---

## 3. Shared components (fix once, repairs many screens)

**Status:** S-01 to S-13 fixed on 2026-12-08, not committed. Left out of the "Look" suggestions: an always-shown header and sticky footer in `Modal` (S-01), and a link and chevron in table rows (S-09; the whole row is keyboard-focusable instead).

### S-01 · High · `Modal` ✔ used by 34 files
- **Problem:** no dialog role, accessible name, Escape, focus trap, initial focus or focus return (`components/Primitives/Modal/Modal.tsx`, `contexts/ModalContext.tsx`).
- **Why:** keyboard users keep typing into the page behind, including money dialogs.
- **Fix:** build on floating-ui's focus manager (already installed) or native `<dialog>`.
- **Look:** one overlay (today two stack to about 72% darkness), header always shown, sticky footer.

### S-02 · High · `ConfirmationModal` overlay and custom pop-ups
- **Problem:** hand-built overlays with none of the dialog behaviour; also message pop-up, push prompt, charge categories, editor link dialogs.
- **Why:** it guards point spending, pass requests and deletes.
- **Fix:** one `Dialog` base for all of them.
- **Look:** bottom sheet on phones, centred card on desktop.

### S-03 · High · Destructive confirmations everywhere
- **Problem:** primary-coloured confirm, title just "Supprimer", item not named.
- **Why:** easy to delete the wrong thing.
- **Fix:** a `danger` variant that names the item and amount.
- **Look:** red button, trash icon, item name in bold.

### S-04 · High · `Input`: labels and errors ✔
- **Problem:** the label is not linked to its field; errors are not announced; `required` is only an asterisk.
- **Why:** screen readers hear unnamed fields; tapping a label does nothing. Measured: 8 unlabelled fields on the student profile.
- **Fix:** real `<label htmlFor>`, `aria-describedby`, `aria-invalid`.
- **Look:** unchanged.

### S-05 · High · `Input`: number fields ✔
- **Problem:** every key except digits, separators, Backspace, Tab and arrows is blocked, so Enter, Delete, Home, End and Ctrl+A/C/V do nothing (`Input.tsx:127-150`).
- **Why:** forms cannot be submitted or corrected normally.
- **Fix:** drop the key filter; use `inputMode` and clean the value on change.
- **Look:** numeric keypad on tablets.

### S-06 · High · `Input`: missing browser attributes
- **Problem:** no `autocomplete`, `name`, `inputMode`, `min`, `max`; login email is not `type="email"`.
- **Why:** password managers and phone keyboards work badly.
- **Fix:** forward standard input attributes.
- **Look:** the right keyboard per field.

### S-07 · High · `Icon` ✔
- **Problem:** every icon is announced by its internal English name ("trash", "chevronRight").
- **Why:** noisy and meaningless in all three languages.
- **Fix:** `aria-hidden` by default; label only when a caller asks.
- **Look:** unchanged.

### S-08 · High · Icons used as buttons
- **Problem:** password eye, line delete, calendar month arrows, badge dismiss and category edit are clickable SVGs; some appear only on hover.
- **Why:** unreachable by keyboard, tiny or invisible on touch.
- **Fix:** one `IconButton` with a translated label and 44 px target.
- **Look:** square hit area, always visible.

### S-09 · High · `OrganismTable`: rows and search
- **Problem:** clickable rows are mouse-only. On pages without search tags, **Enter erases the search** ✔ (`OrganismTable.tsx:442-449`).
- **Why:** records cannot be opened by keyboard; users press Enter to search and lose their text.
- **Fix:** a real link in the first cell; clear only when tags are used.
- **Look:** underline on focus, trailing chevron, a clear (×) button.

### S-10 · High · `Dropdown`
- **Problem:** no arrow keys, Escape or list roles; can be clipped inside dialogs; "Select...", "Search...", "No results" are English.
- **Why:** not usable by keyboard; English inside French and Arabic screens.
- **Fix:** floating-ui list navigation and portal; translate.
- **Look:** unchanged, never clipped.

### S-11 · High · Toggle
- **Problem:** no accessible name, no visible focus, not announced as a switch.
- **Why:** keyboard users cannot see or understand it.
- **Fix:** `role="switch"`, a label, a focus ring.
- **Look:** ring on the track.

### S-12 · Medium · Date and time pickers, uploads
- **Problem:** pickers are French only; upload zone is mouse-only; picker focus does not move into the pop-up.
- **Why:** blocks keyboard and non-French users.
- **Fix:** locale-aware labels; make the zone a button; manage focus.
- **Look:** unchanged.

### S-13 · Medium · `Tabs`, `Button` loading, toasts
- **Problem:** tab arrows move selection without focus and ignore RTL; a loading button loses its label and width; the toast close button has no name and sits on the wrong side in Arabic.
- **Why:** confusing feedback and keyboard behaviour.
- **Fix:** roving focus; keep the label under the spinner; use `end-2`.
- **Look:** buttons no longer jump while saving.

---

## 4. Colour, dark mode and typography

**Status:** V-01 to V-09 fixed on 2026-12-08, not committed.

### V-01 · High · Analytics and reports in dark mode
- **Problem:** `dark:` grey classes fight the theme, which already inverts greys, so cards turn pale (78 matching lines; e.g. `AnnualComparisonView.tsx:403`, caption contrast 2.50:1).
- **Why:** charts and figures become hard to read.
- **Fix:** delete these overrides **together with** the `dark:text-white` ones (see V-02).
- **Look:** the same dark cards as the rest of the app.

### V-02 · High · `dark:text-white` is actually dark
- **Problem:** `white` is remapped to the dark surface colour; e.g. game mode tabs 1.35:1.
- **Why:** invisible text.
- **Fix:** add a never-changing `on-brand` colour and use it.
- **Look:** true white on coloured fills.

### V-03 · High · Tooltip in dark mode ✔
- **Problem:** `bg-gray-900` turns light and the text is light too (1.23:1).
- **Why:** tooltips are unreadable.
- **Fix:** dedicated tooltip colours.
- **Look:** dark bubble, light text in both themes.

### V-04 · High · Dark-mode contrast and focus
- **Problem:** focus ring and primary button fill 1.49:1 against the surface; red text 3.37:1; secondary text 4.26:1.
- **Why:** keyboard focus is nearly invisible.
- **Fix:** lighter dark-mode values (section 9).
- **Look:** a clearly visible lavender focus ring.

### V-05 · High · Light-mode contrast
- **Problem:** `text-gray-400` (152 uses) 3.23:1, `gray-300` 2.27:1; white on green 2.68:1 and on orange 2.35:1 (till tiles and payment buttons).
- **Why:** hints and money buttons are hard to read.
- **Fix:** a darker "subtle" grey; `-700` solid fills.
- **Look:** slightly deeper greens and ambers.

### V-06 · High · `Label` ignores its classes ✔
- **Problem:** it sets size, weight and line height inline, so 243 `font-*` overrides do nothing; 33 `!` workarounds exist.
- **Why:** designers' intent silently disappears; hierarchy looks flat or random.
- **Fix:** emit classes instead of inline styles. Expect visible weight changes; review after.
- **Look:** intended hierarchy appears.

### V-07 · Medium · Heading levels and page titles
- **Problem:** levels follow size, not structure (page title is an `h5`; money values are headings). Measured: most student pages have **no `h1`**.
- **Why:** screen-reader navigation fails.
- **Fix:** add an `as` prop; one `h1` per page.
- **Look:** unchanged.

### V-08 · Medium · Games look like another product
- **Problem:** own stone and amber palette, buttons, cards, spinner and emoji icons.
- **Why:** feels bolted on.
- **Fix:** use shared components and colours (or keep it as a deliberate "arcade" theme: your call).
- **Look:** navy and red like the rest.

### V-09 · Low · Input borders and stray values
- **Problem:** input borders 1.41:1; `primary-950` does not exist; small and large button paddings are overridden.
- **Why:** faint fields; styles that silently do nothing.
- **Fix:** stronger control border; clean tokens.
- **Look:** fields easier to find.

---

## 5. Till and POS

**Status:** P-01 to P-20 addressed on 2026-12-08, not committed. Still open: a recorded purchase cannot be corrected (needs a new server action); the renewal, report-period and password dialogs do not warn before discarding; other lists keep their own filters instead of one shared date bar.

### P-01 · High · Register: focus pulled back to the scanner ✔
- **Problem:** focus listeners and a 1.5 s timer return focus to a hidden input, even with dialogs open (`app/[locale]/(pos)/caisse/register/page.tsx:270-298`).
- **Why:** keyboard and screen-reader users cannot stay on any button.
- **Fix:** read scanner keys at document level.
- **Look:** a small "scanner ready" dot.

### P-02 · High · Trash empties the cart at once
- **Problem:** no confirmation or undo; small icon beside "Subscription" (`OrganismPosOrderPanel.tsx:271-281`).
- **Why:** one mis-tap loses an order.
- **Fix:** undo toast.
- **Look:** move it to the cart header, apart from other buttons.

### P-03 · High · Keypad mirrored in Arabic ✔
- **Problem:** no left-to-right lock, so rows read 3-2-1 (`PosNumpad.tsx`).
- **Why:** wrong quantities and amounts.
- **Fix:** `dir="ltr"`; also accept the physical keyboard.
- **Look:** same keypad in every language.

### P-04 · High · Untranslated payment and analytics screens
- **Problem:** payment names, "Total", "Changer", two-letter codes; analytics headings, charts and dates are French literals.
- **Why:** the main money screen is mixed-language.
- **Fix:** move to the message files; locale-aware dates.
- **Look:** icon plus translated name instead of ES/CR/AC.

### P-05 · High · Invoice accounting actions run immediately
- **Problem:** Post, Credit note and Reset to draft have no confirmation.
- **Why:** a stray click changes financial records.
- **Fix:** confirm with number, client and amount.
- **Look:** destructive actions separated from the primary one.

### P-06 · High · Invoice list totals
- **Problem:** the footer adds only the visible 20 rows and does not say so.
- **Why:** read as business totals.
- **Fix:** server totals, or label "this page".
- **Look:** labelled summary strip above the table.

### P-07 · High · Closing the session
- **Problem:** closes with a shortage without asking; a click outside discards the cash count; a failed summary spins forever.
- **Why:** irreversible cash operation.
- **Fix:** confirm the difference; block outside close; add retry.
- **Look:** recap card: expected, counted, difference.

### P-08 · High · Client file cannot collect a debt
- **Problem:** credits can be created or deleted, not paid; the existing payment dialog is never used.
- **Why:** staff must find the client again at the register.
- **Fix:** a "Collect payment" link into the till.
- **Look:** primary button beside the balance.

### P-09 · High · Failed loads look empty or never end
- **Problem:** pickers and detail pages show "no results", endless spinners or a closed till after an error.
- **Why:** staff think data or the session is gone.
- **Fix:** one error state with retry.
- **Look:** same inline error card everywhere.

### P-10 · Medium · Cart editing is hidden
- **Problem:** no per-line remove or +/−; removal means typing quantity down to 0; disabled Pay gives no reason.
- **Why:** slow, unclear checkout.
- **Fix:** stepper, remove button, short hint.
- **Look:** `[− 2 +] ×` on the selected line.

### P-11 · Medium · Stock and sale actions without confirmation
- **Problem:** Confirm sale, Create invoice and stock overwrite are single clicks; purchases cannot be corrected.
- **Why:** mistakes are hard to reverse.
- **Fix:** confirm with old and new values.
- **Look:** "12 → 8" preview.

### P-12 · Medium · Unsaved work discarded
- **Problem:** Back, Cancel or a click outside drops edits.
- **Why:** long forms get retyped.
- **Fix:** warn when there are changes.
- **Look:** "Unsaved changes" chip by Save.

### P-13 · Medium · Pickers silently cut results
- **Problem:** limits of 30 or 100 with no hint; search not focused; no "create client" from an empty result.
- **Why:** records seem missing.
- **Fix:** server search, "30 of N", autofocus, create action.
- **Look:** count line at the bottom.

### P-14 · Medium · Weak search and filters
- **Problem:** no date filter on sales; none at all on sessions; no sorting (clients by debt); searches not debounced.
- **Why:** daily lookups mean paging.
- **Fix:** shared filter bar with date range and sort.
- **Look:** same bar on every list.

### P-15 · Medium · Figures used as filters
- **Problem:** "Total credit" filters to everything, two cards share a filter, focus outline removed.
- **Why:** confusing.
- **Fix:** static figures plus one segmented filter.
- **Look:** chips under the cards.

### P-16 · Medium · Document line editor
- **Problem:** at least 1024 px wide; inputs unnamed **(check on screen)**.
- **Why:** totals and delete go off-screen on tablets.
- **Fix:** stacked line cards on small screens.
- **Look:** one card per line, total at the end.

### P-17 · Medium · Products list controls
- **Problem:** own pagination at the top with English labels; three look-alike unlabelled dropdowns; statistics depend on a category named "Buvette".
- **Why:** hard to scan, fragile.
- **Fix:** shared pagination, labelled filters, reset.
- **Look:** "Category / Type / Stock".

### P-18 · Medium · Weak outcome signals
- **Problem:** out-of-stock tiles still add; credit sale shows only a toast; closing gives no summary.
- **Why:** oversells and doubt.
- **Fix:** "Out of stock" badge; receipt and closing summary.
- **Look:** ribbon on the tile.

### P-19 · Medium · Closed till disables the top bar
- **Problem:** no sign-out, language or theme while closed (`OrganismPosClosedTill.tsx:99-133`).
- **Why:** the next staff member is stuck.
- **Fix:** disable only the till controls.
- **Look:** header stays bright.

### P-20 · Low · Small targets, right-to-left leftovers, raw text
- **Problem:** 24-36 px till controls; physical left/right in analytics; raw markers shown as notes.
- **Why:** mis-taps and unpolished Arabic.
- **Fix:** 44 px, start/end utilities, readable labels.
- **Look:** document buttons in a 2×2 grid.

---

## 6. Back office

**Status:** B-01 to B-19 addressed on 2026-12-08, not committed. Still open: the recycle bin has no search on invoices, quotes and subscriptions (the box was removed, there is no server search); filter links and chips exist only on reservations and the audit log; the settings leave warning does not catch the browser Back button. Reverted at your request on 2026-12-09: the labels under the module icons (part of B-19); the module bar is as before.

### B-01 · High · Forms lose typed data
- **Problem:** a click outside closes booking, user, room, professor and income forms; the booking form also closes after a rejected price.
- **Why:** a mis-click at the desk wipes a booking.
- **Fix:** confirm discard when changed; close only on success.
- **Look:** error under the price field.

### B-02 · High · Calendar drag and drop
- **Problem:** drop reschedules at once, no undo; does not work on touch (`private/calendar/page.tsx:406-429`).
- **Why:** paid bookings move by accident.
- **Fix:** Undo toast; "Move" in the edit form.
- **Look:** ghost slot showing the target time.

### B-03 · High · Calendar by keyboard and on tablets
- **Problem:** events cannot be opened by keyboard; the add button is invisible until hover.
- **Why:** reception tablets have no visible way to add in month view.
- **Fix:** real buttons; hide only on devices that hover.
- **Look:** small permanent "+" on touch.

### B-04 · High · Calendar day view
- **Problem:** ignores "colour by", so the legend is wrong; payment shown by colour alone; breaks in Arabic.
- **Why:** misleading.
- **Fix:** follow the setting; add a paid label.
- **Look:** "Non payé" tag.

### B-05 · High · Calendar on small screens
- **Problem:** seven columns of text at 375 px **(check on screen)**.
- **Why:** entries truncate to nothing.
- **Fix:** day list on phones, 3-day view on tablets.
- **Look:** dots in month view, list below.

### B-06 · High · Searches that do nothing
- **Problem:** recycle bin search box is not connected; newsletter recipient search never matches names or emails.
- **Why:** staff conclude the item does not exist.
- **Fix:** connect them or remove the box.
- **Look:** unchanged.

### B-07 · High · Wrong figures on Rooms and Professors
- **Problem:** capacity, average rate and counts cover only the current 10 rows.
- **Why:** numbers change when paging.
- **Fix:** totals from the server, or remove the cards.
- **Look:** only true totals.

### B-08 · High · Reservations bulk delete
- **Problem:** selection survives paging and filtering; clicking a row selects instead of opening.
- **Why:** hidden rows can be deleted.
- **Fix:** clear on filter change or list the items in the confirmation.
- **Look:** sticky "N selected · clear" bar.

### B-09 · Medium · Vague messages
- **Problem:** success toasts read "Créer", "Supprimer"; errors show only the field name.
- **Why:** users cannot tell what happened or what is wrong.
- **Fix:** full sentences.
- **Look:** "Réservation créée".

### B-10 · Medium · Money entry
- **Problem:** "12,5" fails; dates start empty.
- **Why:** French users type commas; extra clicks daily.
- **Fix:** accept commas, default to today.
- **Look:** "DT" suffix.

### B-11 · Medium · Booking form and room finder
- **Problem:** end time does not follow start; status can become cancelled without asking; old results stay bookable; raw dates in errors.
- **Why:** booking mistakes.
- **Fix:** keep the duration, confirm, refresh results.
- **Look:** duration chip.

### B-12 · Medium · Reports invent values
- **Problem:** with no data, a green "100%" collection rate and 20% bars appear.
- **Why:** false performance.
- **Fix:** "—" or a skeleton.
- **Look:** neutral grey.

### B-13 · Medium · Untranslated back-office text
- **Problem:** chart text, recipient picker, recycle bin enums, fixed French dates.
- **Why:** broken English and Arabic.
- **Fix:** message files, one date helper.
- **Look:** status badges.

### B-14 · Medium · Filtering
- **Problem:** table spinner on every keystroke; no sort or reset on reservations; audit log has almost no filters.
- **Why:** slow lookups.
- **Fix:** debounce, keep previous rows, filters in the address.
- **Look:** labelled filter bar with chips.

### B-15 · Medium · Daily income page
- **Problem:** about 11 figure cards above unbounded, unsearchable tables.
- **Why:** the daily entry list is far down and keeps growing.
- **Fix:** current month by default, paginate, collapse figures.
- **Look:** 3 key figures plus "Details".

### B-16 · Medium · Settings drafts
- **Problem:** drafts hide or vanish when switching section; no leave warning; an internal "key" field is exposed.
- **Why:** silent loss.
- **Fix:** leave warning; generate keys.
- **Look:** dot beside the changed section.

### B-17 · Medium · Student points
- **Problem:** the balance is overwritten with no preview or confirmation.
- **Why:** a typo changes someone's rewards.
- **Fix:** show and confirm the change.
- **Look:** "120 → 20 (−100)".

### B-18 · Medium · Dead ends
- **Problem:** a staff notification only marks itself read; unpaid bookings on a professor page cannot be opened; calendar edit has no cancel or delete; newsletter test dialog will not close.
- **Why:** extra searching, stuck dialogs.
- **Fix:** deep links and row actions.
- **Look:** "Marquer payé" on the row.

### B-19 · Low · Navigation details
- **Problem:** 32 px menu buttons, no Escape in the drawer, icon-only modules on laptop, unmirrored arrows, some links skip the language router **(check)**.
- **Why:** harder to learn and use.
- **Fix:** 44 px, labels or tooltips, localised router.
- **Look:** label under module icons.

---

## 7. Student space and public pages

**Status:** E-01 to E-20 addressed on 2026-12-08, not committed. Still open: a reset or activation link opened on another device still returns to the staff login (the email link must change); the page back arrow inside a game still leaves without asking.

### E-01 · High · Password flows send students to the staff login
- **Problem:** back, success and cancel all go to `/login`.
- **Why:** students think they are in the wrong app.
- **Fix:** return to `/espace/login`, keeping the email.
- **Look:** student-branded panel.

### E-02 · High · Pass catalogue has no way back
- **Problem:** with passes listed there is no home link or sign-out.
- **Why:** an installed app has no browser Back.
- **Fix:** header link or move it into the student layout.
- **Look:** back arrow.

### E-03 · High · One tap requests a priced pass
- **Problem:** only the half-day pass asks; requests are limited to one a day.
- **Why:** a mis-tap while scrolling locks the day.
- **Fix:** confirm every pass.
- **Look:** sheet with name, price, duration.

### E-04 · High · Buvette order cannot be reviewed
- **Problem:** only count and total; hidden items cannot be checked; sends at once; cart lost on leaving.
- **Why:** wrong orders at the desk.
- **Fix:** cart sheet with lines and confirm; remember the cart.
- **Look:** tap the total to open it.

### E-05 · High · Access QR needs a connection
- **Problem:** nothing is cached; opening offline shows the offline page.
- **Why:** weak signal at the door means no pass.
- **Fix:** keep the last card and its expiry on the device.
- **Look:** full-screen QR with an "offline" note.

### E-06 · High · Long notifications cannot be read
- **Problem:** clipped to 2 lines; tapping one without a link closes the panel.
- **Why:** the message is lost.
- **Fix:** expand in place.
- **Look:** "more" chevron.

### E-07 · Medium · Home is crowded above the access card (seen)
- **Problem:** on a phone the reward banner and the wheel card come before the QR. The wheel card is the one added in this project's latest work.
- **Why:** the most used thing needs scrolling.
- **Fix:** put the access card first, or shrink both banners to one row.
- **Look:** compact chips under the greeting.

### E-08 · Medium · Empty cart bar is always there (seen)
- **Problem:** about 150 px saying "Le panier est vide." over the product list.
- **Why:** a quarter of a small screen is wasted.
- **Fix:** show it once something is added.
- **Look:** slim bar that slides in.

### E-09 · Medium · Tabs cut off on Rewards (seen)
- **Problem:** the third tab reads "Classer…" with no hint that it scrolls.
- **Why:** the ranking is easy to miss.
- **Fix:** equal-width segmented control.
- **Look:** three tabs, shorter labels.

### E-10 · Medium · Bottom navigation
- **Problem:** "Crédit" appears late and shifts tabs; six tabs are tight.
- **Why:** mis-taps.
- **Fix:** five fixed tabs; credit as a card.
- **Look:** stable bar.

### E-11 · Medium · Pop-ups pile up on first visit
- **Problem:** message, push prompt and install banner; a closed message returns.
- **Why:** dialogs before the pass.
- **Fix:** one at a time; remember "close".
- **Look:** inline card.

### E-12 · Medium · Registration and login errors
- **Problem:** seven fields; invalid submit focuses nothing; login failure is a toast only; third failure redirects and drops the email; some titles are English.
- **Why:** looks broken on phones.
- **Fix:** inline errors, focus the first one, translate.
- **Look:** red notice above the button.

### E-13 · Medium · Auth forms and keyboard
- **Problem:** Enter is intercepted even on links and Cancel; activation has no form at all.
- **Why:** wrong action for keyboard users.
- **Fix:** use native form submit.
- **Look:** unchanged.

### E-14 · Medium · Network errors read as invalid links
- **Problem:** reset and activation show dead ends on a failed request.
- **Why:** users request new links needlessly.
- **Fix:** separate the cases and offer retry.
- **Look:** retry button.

### E-15 · Medium · Profile form
- **Problem:** very long page; no show-password; emptied phone or ID may not clear **(check server)**.
- **Why:** silent failures.
- **Fix:** two real forms, collapsible password section.
- **Look:** shorter page.

### E-16 · Medium · Games quit on one tap
- **Problem:** give up, change settings and leave room act immediately.
- **Why:** lost games.
- **Fix:** confirm during a live game.
- **Look:** quieter quit link.

### E-17 · Medium · Teacher portal
- **Problem:** week view default on phones; no error state in history; 32 px menu buttons.
- **Why:** lots of scrolling; failures look like missing bookings.
- **Fix:** day view on phones; error with retry.
- **Look:** agenda list.

### E-18 · Medium · Small controls and waiting states
- **Problem:** buvette steppers 32-36 px without product names; claim QR never refreshes after the staff scan.
- **Why:** mis-taps; students show a used code.
- **Fix:** 44 px, named buttons, auto-refresh.
- **Look:** success tick when scanned.

### E-19 · Low · Sub-page headers
- **Problem:** referral, report, credit and buvette show only the logo; wheel and games have their own back links.
- **Why:** inconsistent navigation.
- **Fix:** one header with title and back.
- **Look:** arrow plus title.

### E-20 · Low · Unfinished edges
- **Problem:** English 404 with no way home; unsubscribe stays light in dark mode and ignores failures; referral figures hard-coded on home; points history capped at 30.
- **Why:** looks unfinished.
- **Fix:** translate, handle errors, read real values, "load more".
- **Look:** branded empty states.

### Measured on the student pages

At 375, 768, 1024 and 1440 px, across 12 pages: **no page-level horizontal overflow**. Found: unlabelled fields on profile (8), buvette search and report form; no `h1` on most pages; the wheel's slice names are drawn below 12 px; "Tous les défis" link is only 17 px tall.

---

## 8. Frontend code audit

**Status:** CQ-01 fixed on 2026-12-08. The repetition counts in the table, and the design system in section 9, are not numbered issues and were not refactored.

| Finding | Count | Consequence |
|---|---|---|
| Card shell written by hand | 135 times, 9 spellings, 75 files | Cards drift apart |
| Distinct `rounded-*` / `shadow-*` | 21 / 15 | No clear elevation or shape rule |
| Raw `<button>` vs `Button` | 165 vs 297 | Focus, loading and size differ |
| Tailwind default palettes (stone, amber…) | 414 uses, 48 files (55 outside games) | Off-brand colours |
| `dark:` classes | 457, 50 files | Fights the automatic theme |
| Inline `style={}` outside primitives | 66, 24 files | Not themeable |
| Hand-rolled overlays | 8 places | Different behaviour each |
| Hand-rolled segmented controls | 7 | `Tabs` pills already exists |
| Hand-built pagers / empty states | 3 / 5 | Duplicated work |
| Unused primitives | `ColorPicker`, `Radio`, `Stepper` | Dead code |
| z-index values bypassing `zIndex.ts` | up to 13000 | Layering bugs |
| Breakpoints | `sm`=577, `md`=1131, `lg`=1201 | Not what developers expect |

**CQ-01 · High · `Div` component** ✔ (`components/Primitives/Div/Div.tsx`)
- **Problem:** every `Div` adds a document-wide click listener, used or not (about 1,200 uses, 2 need it).
- **Why:** each click runs hundreds of handlers; forces client rendering.
- **Fix:** add the listener only when `onClickSelf` is given.
- **Look:** none; a snappier app.

---

## 9. Proposed design system

It keeps today's identity and names what already exists.

### Colour

Keep the scales (navy `primary`, red `accent`, `gray`, `success`, `warning`); make `danger` an alias of `accent`. Add meaning-based colours with explicit light and dark values:

| Token | Light | Dark |
|---|---|---|
| `bg` / `surface` | gray-25 / white | current dark values |
| `text` / `text-muted` | gray-900 / gray-500 | gray-900 / gray-600 |
| `text-subtle` | darker than today's gray-400 | gray-600 |
| `border` / `border-control` | gray-200 / mid grey (3:1) | gray-100 / gray-500 |
| `brand-solid` / `on-brand` | primary-500 / white | same fill, lighter border / white |
| `focus-ring` | primary-500 | light lavender (4.5:1) |
| Status soft / solid | `-50` + `-700` text / `-700` + white | soft flips, solid stays |

### Type

| Role | Size / weight | Element |
|---|---|---|
| Page title | 24 / 600 | `h1` |
| Section | 20 / 600 | `h2` |
| Card title | 16 / 600 | `h3` |
| Body | 14 / 400 (16 for long reading) | text |
| Caption | 12 / 500 | text |
| Hero figure | 30-36 / 700 | text, not a heading |

Weights 400-700 only. Nothing below 11 px.

### Spacing, shape, depth

- **Spacing:** 4, 8, 12, 16, 24, 32. Card padding 16 on phones, 20-24 above.
- **Breakpoints:** 577, 768, 1024, 1280.
- **Radius:** 8 menu items · 12 controls · 16 cards and tables · 24 dialogs · full for pills.
- **Shadows:** cards use a border only; small for controls, large for pop-ups and dialogs.
- **Layers:** sticky, navigation, dropdown, dialog, toast, from `zIndex.ts` only.

### Components

| Component | Rule |
|---|---|
| Button | primary, secondary, tertiary, **danger**; 32 / 40 / 48 px; 44 on touch; keeps its label while loading |
| Input, Select, Date | one `Field` wrapper (label, hint, error); 40 px; 16 px text on phones |
| Table | `OrganismTable` only; numbers end-aligned; cards below 1024 |
| Card | surface, border, 16 radius |
| Dialog | 400 / 520 / 720 px and a 560 drawer; header always; sticky footer; Escape and focus handled |
| Navigation | one top bar and drawer; current page marked; 44 px items |

### New reusable pieces

`Field`, `IconButton`, `Dialog` + `ConfirmDialog`, `Menu`/`Popover`, `Card`, `PageHeader`, `FilterBar`, `SegmentedControl`, `Pagination`, `EmptyState`, `ErrorState`, `StatusPill`, `ChartCard`.

---

## 10. Roadmap

Sizes: S = under a day, M = 1-3 days, L = about a week or more. They are estimates. No business logic or backend change is intended, except where a figure or search needs data from the server (B-06, B-07, P-06), which should be agreed separately.

### Phase 1: critical fixes

| Step | Work | Issues | Size |
|---|---|---|---|
| 1.1 | Four critical bugs | C-01 to C-04 | S |
| 1.2 | `Input`, `Icon`, `IconButton`, table Enter | S-04 to S-09 | M |
| 1.3 | Accessible `Dialog` and danger confirmations | S-01 to S-03, S-11 | M |
| 1.4 | Till safety: cart undo, keypad, focus, session close, invoice actions | P-01 to P-03, P-05, P-07 | M |
| 1.5 | Dark mode and contrast | V-01 to V-05 | M |
| 1.6 | Lost data and navigation: form guards, student login routes, pass page | B-01, B-02, B-08, E-01 to E-03 | M |

### Phase 2: design consistency

| Step | Work | Issues | Size |
|---|---|---|---|
| 2.1 | Colour tokens, type scale, fix `Label` | V-06, V-07, V-09 | M |
| 2.2 | `Card`, `PageHeader`, `EmptyState`, `ErrorState`, `StatusPill` | P-09, E-19, section 8 | L |
| 2.3 | One list pattern: filter bar, search, sort, pagination | P-13 to P-17, B-06, B-14 | L |
| 2.4 | Translate everything left | P-04, S-10, S-12, B-13 | M |
| 2.5 | Messages and forms wording | B-09 to B-11, E-12 to E-15 | M |
| 2.6 | `Div` cleanup and breakpoints | CQ-01 | M |

### Phase 3: visual and experience improvements

| Step | Work | Issues | Size |
|---|---|---|---|
| 3.1 | Calendar for touch and phones | B-03 to B-05 | L |
| 3.2 | Buvette cart sheet, home order, rewards tabs, offline pass | E-04, E-05, E-07 to E-10 | L |
| 3.3 | Till ergonomics and receipts | P-08, P-10 to P-12, P-18 to P-20 | M |
| 3.4 | Dashboards and daily income | B-07, B-12, B-15, P-06 | M |
| 3.5 | Remaining polish, games theme | V-08, E-06, E-11, E-16 to E-18, E-20, B-16 to B-19, S-13 | L |

**Recommended first step:** 1.1. It is small, removes the four riskiest problems and touches no design decision.

Before Phase 2, do one on-screen pass of the back office and till with an admin signed in, since none of it has been viewed.
