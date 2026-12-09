# Biblio Squad: UI/UX audit, third pass (after the fixes)

Date: 9 December 2026. Compared with [the second audit](2026-12-09-ui-ux-audit.md) and its [54-problem list](2026-12-09-ui-problems.pdf). Nothing in the app was changed for this pass.

## 1. Result in short

- Of the 54 problems listed after the second audit, **50 are fixed**. 4 remain, all deliberate or needing a server change (see section 3).
- **No critical issue** and **no high issue in the back office or student space**.
- **2 new high issues** in the till, both dark-mode readability.
- About **60 new smaller findings**: 22 medium, 38 low. Most are small accessibility and touch-size gaps, plus English server messages.

## 2. How it was checked, and what was not

Four independent reviewers read the code, one per area: student space and public pages, till, back office with shared components, and backend messages and validation. I re-checked two findings myself (marked **✔**). The rest rest on the reviewer's reading of the code.

**Not done this time:** no screen was rendered or measured. The student space and till need a login, and this pass had no new on-screen measurement at 375, 768, 1024 or 1440 px. Touch sizes are judged from class names. Dark-mode contrast is from token values. A real screen reader and real touch devices were not used.

Paths are relative to `frontend/src` unless marked `backend/`.

## 3. Problems from the second audit that are still open

| What | Why still open |
|---|---|
| English server messages on student register, join, profile | Backend sends English text; frontend shows it as is (see M-17) |
| Browser Back skips the leave warning (games, forms) | Browsers allow no custom prompt on Back; a history guard is possible (see M-12) |
| Disabled Pay gives no reason on the phone products view | Not fixed (see H-2) |
| Dates always in French on the till | Chosen on purpose earlier; still `fr-FR` in `lib/pos-api.ts:270,287` |

Confirmed fixed by the reviewers: dark-mode switches and report period switch, student sign-out clearing data, device data cleared on join/register, loader no longer blocks the page, menu drawer focus, field errors, failed loads show dashes, leave guards on detail pages, date range and sort on invoices and subscriptions, stock-entry cancel, scan detection, tablet calendar, games using the app buttons and spinner, retry on error lists, and more.

## 4. New problems: high

### H-1 · Validate button is hard to read in dark mode ✔
- **Where:** `components/Organisms/Pos/OrganismPosPaymentScreen.tsx:541` (and the change card at `:327`).
- **Problem:** white text on `success-600/700`, which turn pale green in dark mode (lightness about 0.75 to 0.80).
- **Why:** it is the button that confirms a payment.
- **Fix:** use `bg-solid-success`, as the phone bar at `:606` already does.

### H-2 · Pay is disabled with no reason on the phone products view
- **Where:** `app/[locale]/(pos)/caisse/register/page.tsx:491,574`.
- **Problem:** with a zero-quantity line the button is grey and nothing says why.
- **Fix:** show the existing hint text next to the button.

## 5. New problems: medium

**Till**
- **M-1** Back and forward arrows are not mirrored in Arabic on six detail pages, the order panel and the receipt screen (`private/caisse/*/[id]/page.tsx`, `OrganismPosOrderPanel.tsx:381,393`, `OrganismPosReceiptScreen.tsx:61`).
- **M-2** Subscriptions list shows the error and "no subscriptions" together (`private/caisse/subscriptions/page.tsx:277`).
- **M-3** Toasts show English fallbacks: 79 `'Failed to …'` strings in `lib/pos-api.ts`.
- **M-4** On phones the payment keypad is below the fold after choosing Cash (`OrganismPosPaymentScreen.tsx:493`).
- **M-5** Closing the session with a zero difference needs no confirmation (`PosCloseSessionModal.tsx` ~185).
- **M-6** More white-on-fill spots weak in dark mode: `PosDocumentPickerModal.tsx:456`, `OrganismPosOrderPanel.tsx:373`, `OrganismPosProductGrid.tsx:51`.

**Back office and shared**
- **M-7** Daily income summary still shows 0 after a failed load, and the previous-month-rest form can then save 0 over the real figure (`DailyIncomeSummary.tsx:128`, `daily-income/page.tsx:700`).
- **M-8** Notification bell and user menu panels do not take focus or close properly with Escape (`NotificationBell.tsx:167`, `UserMenu.tsx:96`).
- **M-9** Modals close when a text selection ends over the backdrop, losing typed input (`Primitives/Modal/Modal.tsx:75`).
- **M-10** Newsletter editor toolbar buttons are named "B", "I", "H1" and are 32 px; the editor has no label (`NewsletterBodyEditor.tsx`). Alt text and file names go into HTML unescaped (`:152,212`).
- **M-11** Reservation and audit-log pages fire a query with the wrong filters before the URL filters apply (`hooks/useUrlFilters.ts`).
- **M-12** Browser Back skips the leave warning on forms and in games (`useLeaveGuard.tsx`, `GameShell.tsx`). The leave dialog button reads "Back".
- **M-13** Desktop submenu: a tap on touch laptops opens then closes it (`OrganismAppTopBar.tsx:171`).
- **M-14** Language switcher label is English and its links are 28 px (`LanguageSwitcher.tsx:277,189`).
- **M-15** One failed notification poll turns every empty table into "load failed" and shows a red banner that ignores dark mode (`LoadErrorBanner.tsx`, `useFailedLoads.ts`).

**Student space and games**
- **M-16** Room-code and digit inputs use `focus:ring`, so in dark mode the ring is nearly invisible ✔ (`RoomLobby.tsx:89`, `GuessInput.tsx:155`, `PlayerPicker.tsx:83`, `TikiSetup.tsx:69`).
- **M-17** Server error text is shown raw on register, join, enter, profile and the buvette. All backend messages are English (`backend/` auth, student and pos services). Messages with data in them (stock, hours) cannot be translated at all.
- **M-18** Report form: category buttons are not a proper radio group, errors are not announced, focus does not go to the first error (`espace/signaler/page.tsx`).
- **M-19** Photo-edit button is 36 px (`espace/profil/page.tsx:238`).
- **M-20** Half-day warning depends on French words in the pass name (`espace/enter/page.tsx:22`).
- **M-21** Referral link has no `dir="ltr"`, so it can display reordered in Arabic; a missing code shows a dead end without retry (`espace/parrainage/page.tsx`).
- **M-22** The admin message popup can appear during a running game (`EspaceMessagePopup.tsx`).

**Backend, visible in the UI**
- **M-23** Invoices and subscriptions: a date range with From after To silently returns nothing; on subscriptions, `sort` does nothing on the current, ended and expiring tabs; the tab counts ignore search and dates (`backend/` pos services).
- **M-24** Cancelling a purchase can leave stock negative if a sale lands at the same moment (`pos-catalog.service.ts:794`).
- **M-25** Out-of-stock products are missing from the low-stock alert (`pos-catalog.service.ts:325`).

## 6. New problems: low

**Till**
- L-1 Dates and the percent on subscription pages use fixed locales (`subscriptions/[id]/page.tsx:88`, `clients/[id]/page.tsx:72`, `ProductSalesCharts.tsx:51`); the denominations say "DT" in code.
- L-2 Invoice filter button does not highlight for dates, sort or search; empty state never says "no match" (`invoices/page.tsx:58`).
- L-3 "Deposit rest" row is a focusable button that does nothing; the remove-payment button has no method in its name; backspace and clear keys have no name.
- L-4 Phone busy overlay does not stop keyboard focus behind it; the payable badge count is not announced.
- L-5 "Clear dates" does not reset the sort and stretches full width (`PosDateSortBar.tsx`).
- L-6 Refund has no confirmation and no request id (`OrganismPosOrderDetail.tsx` ~285).
- L-7 Closed-till difference has no sign or colour.

**Back office and shared**
- L-8 Table: `mr-1.5` not RTL-safe, 32 px page buttons, sort icon hidden until hover (`OrganismTable.tsx:1156,559,162`).
- L-9 Report period switch has no pressed state; its dropdowns are not linked to their labels; room filter has weak focus (`Reports/*`).
- L-10 Theme toggle is 36 px and does not say its state; drawer is named "Open menu".
- L-11 Date picker, month picker and dropdown options are under 44 px; out-of-month day numbers are still too pale (`MonthView.tsx:126`); month day cell is not keyboard-operable.
- L-12 No skip-to-content link in the staff or student layouts.
- L-13 Toasts are not mirrored in Arabic and do not follow dark mode (`RouteProviders.tsx:53`).
- L-14 Announcement and newsletter recipient pickers: 20 px remove buttons, unlabeled search, no combobox semantics, colours not themed.
- L-15 Audit log, student and teacher space, newsletters and both reports lack the retry error state.
- L-16 Locale mapping repeated six times and inconsistent; many local date formatters that only forward; one `fr-FR` time formatter repeated.
- L-17 About 10 unused components and 4 empty modal folders; five pages over 1,000 lines.

**Student space and games**
- L-18 Report message is cut silently at the limit with no counter; notification unread state is colour only; several chips and the bell are 30 to 40 px; game option labels about 40 px; Ultimate tic-tac-toe cells about 30 px.
- L-19 Join page has no `main` and a silent spinner; activation dead-link detection matches an English message; pass buttons share one name.
- L-20 Student login pushes to forgot-password after three failures; the reset-sent confirmation is a toast before an immediate redirect.
- L-21 Products removed from the catalogue vanish from the cart with no notice; points balance not formatted like the rest.

**Backend**
- L-22 Three different error shapes reach the UI; full ISO dates accepted; search matches numbers loosely; `?page=99999999999` gives a 500; a cost-price and revenue-summary exposure to the till role should be confirmed as intended.

## 7. Scores

| Dimension | 9 Dec (2nd) | Now | Note |
|---|---|---|---|
| Visual identity | 7 | 7 | Games now match the app |
| Layout and responsive | 8 | 8 | Not re-measured |
| Consistency | 5 | 7 | Hand-built pieces mostly gone; dead components remain |
| Usability | 7 | 8 | Leave guards, retry, date filters in |
| Accessibility | 7 | 7 | Big gaps closed; many small touch and focus items found |
| Dark mode | 7 | 8 | Two till buttons and game focus rings left |
| Translation | 8 | 7 | Keys complete; English server messages are the main gap |

Scores are a design judgement, not a measurement.

## 8. Suggested order

1. H-1 and H-2 (payment screen).
2. M-17 server messages with codes, then M-3 toast fallbacks (largest translation gap).
3. M-7, M-24 (money and data risks).
4. Touch sizes, focus and Arabic mirroring as one sweep (M-1, M-16, L-8 to L-14, L-18).
