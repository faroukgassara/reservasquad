# Biblio Squad: UI/UX and design audit, second pass

Date: 9 December 2026. Compared with [the first audit](2026-12-08-ui-ux-audit.md). Nothing in the app was changed for this pass.

## 1. Result in short

- Of the **86 issues** in the first audit, **67 are fixed, 19 are partly fixed and none is untouched**.
- The 4 critical issues are fixed. No new critical issue was found.
- **38 new issues** were found: 4 high, 11 medium, 23 low. Some were missed the first time; others came with the fixes.
- 13 of the partly fixed items had been marked as done after the fixing work. The rescan shows they were not complete.

## 2. How it was checked, and what was not

| Area | Code rescanned | Measured or seen on screen |
|---|---|---|
| Student space and public menu (14 pages) | Yes | Yes: 375, 768, 1024 and 1440 px, signed in as a demo student, French. 8 pages also in Arabic at 375 px |
| Login, register, forgot password | Yes | Yes: 375 and 1440 px, signed out |
| Back office and till (22 screens) | Yes | Yes, **with empty made-up data**: 375 and 1440 px, most also 1024 |
| Daily income, settings, announcements, push, till landing, teacher portal | Yes | **No** (they did not render with the made-up data) |
| Reset password, activate, unsubscribe, join | Yes | No |

Not done: real screen reader, real touch devices, tables filled with many rows, a full look at the light theme, and the wheel's drawn text size.

The code rescan was done by four independent reviewers, one per area. Items marked **✔** I re-checked myself. The others rest on the reviewer's reading and cite a file.

Paths are relative to `frontend/src`. `private/` means `app/[locale]/(private)/`.

## 3. Overall assessment

Scores are a design judgement, not a measurement.

| Dimension | 8 Dec | 9 Dec | In one line |
|---|---|---|---|
| Visual identity | 7 | 7 | Unchanged; games now match the app |
| Layout and responsive | 7 | 8 | No page-level sideways scroll on any measured screen |
| Consistency | 4 | 5 | Off-brand colours almost gone; cards and buttons still hand-built |
| Usability | 5 | 7 | Money actions now confirm; a few new rough edges |
| Accessibility | 3 | 7 | Dialogs, labels and icons repaired; menu drawer and some fields remain |
| Dark mode | 4 | 7 | Two clear failures left: switches and the report period switch |
| Translation (fr/en/ar) | 6 | 8 | 2,885 keys in each language, none missing; some dates and server errors are not translated |

### Most problematic screens now

| Rank | Screen | Why |
|---|---|---|
| 1 | Shared student devices (sign-out, join, register) | Previous student's notifications, cart or pass can remain |
| 2 | Reports and daily income | Invisible period switch in dark mode; a failed load shows 0 |
| 3 | Invoices list | One total has a broken label |
| 4 | Till presence list | Search matches hidden values; a page can show "nobody" |
| 5 | Calendar and teacher booking | The full-page loader blocks the menu |

## 4. Status of the first audit's 86 issues

| Group | Fixed | Partly |
|---|---|---|
| Critical C-01 to C-04 | 4 | 0 |
| Shared components S-01 to S-13 | 13 | 0 |
| Colour and type V-01 to V-09 | 4 | 5 |
| Till P-01 to P-20 | 13 | 7 |
| Back office B-01 to B-19 | 15 | 4 |
| Student and public E-01 to E-20 | 17 | 3 |
| Code CQ-01 | 1 | 0 |
| **Total** | **67** | **19** |

### What remains on the partly fixed ones

| ID | What remains | Where |
|---|---|---|
| V-01 | Report period switch still broken in dark mode (see H-1) | `components/Organisms/Reports/ReportPeriodToolbar.tsx:42` |
| V-02 | White icons on fills that turn light in dark mode | `components/Organisms/Pos/OrganismPosProductGrid.tsx:61,71` |
| V-05 | Very pale grey on clickable day numbers | `components/Primitives/DatePicker/DatePickerCalendar.tsx:139`, `components/Calendar/MonthView.tsx:126` |
| V-08 | Games keep their own button and spinner | `features/espace-games/components/` |
| V-09 | Faint borders return once a field has a value; some shades used do not exist | `components/Primitives/Dropdown/Dropdown.tsx:61` |
| P-04 | Some dates are always French | `lib/pos-api.ts:270,287` |
| P-09 | Sessions page shows zeros after a failed load | `private/caisse/sessions/page.tsx:168` |
| P-10 | Disabled Pay gives no reason in the phone products view | `app/[locale]/(pos)/caisse/register/page.tsx:566` |
| P-11 | A recorded purchase cannot be corrected (needs a server change) | |
| P-12 | Menu links still drop unsaved edits on invoice, sale, subscription and product pages | `private/caisse/invoices/[id]/page.tsx:141` |
| P-14 | No date range or sort on invoices and subscriptions | |
| P-20 | A few text links are too small to tap | `components/Modals/PosDocumentPickerModal/PosDocumentPickerModal.tsx:460` |
| B-05 | Tablet calendar has no 3-day layout | `components/Calendar/WeekView.tsx:76` |
| B-10 | New booking from Reservations starts with an empty date | `private/reservations/page.tsx:899` |
| B-16 | Browser Back and notification clicks skip the leave warning | `hooks/useLeaveGuard.tsx:29` |
| B-19 | Module switcher button is small below laptop width | `components/Organisms/ModuleSwitcher/ModuleSwitcher.tsx:103` |
| E-01 | Reset or activation link opened on another device goes to the staff login | `lib/auth-origin.ts:43` |
| E-12 | Server error messages show in English | `app/[locale]/(public)/espace/register/page.tsx:118` |
| E-16 | The in-game back arrow leaves without asking | `features/espace-games/components/GameShell.tsx:27` |

## 5. New issues: high

### H-1 · Report period switch is invisible in dark mode ✔
- **Page:** daily income and both reports (`ReportPeriodToolbar.tsx:42`).
- **Problem:** its background does not follow the theme. The unselected label measures 1.01:1.
- **Why:** staff cannot see the other choice.
- **Fix:** use the same grey as the shared tabs.
- **Look:** a dark pill with a readable second label.

### H-2 · Switches cannot be read in dark mode ✔
- **Page:** every on/off switch (`components/Primitives/Toggle/Toggle.tsx:79,88`).
- **Problem:** the knob takes the card colour: 1.28:1 on, 1.96:1 off. "On" looks weaker than "off".
- **Why:** settings such as newsletters or stamp duty can be misread.
- **Fix:** a knob that stays white and a brighter "on" track.
- **Look:** the same switch in both themes.

### H-3 · Invoices summary has a broken label ✔
- **Page:** invoices list (`private/caisse/invoices/page.tsx:297`).
- **Problem:** the label expects an amount ("Due: {value}") and is given none. This came with the fix for P-06.
- **Why:** the fourth total shows an error or a raw key.
- **Fix:** use a label with no placeholder.
- **Look:** "Due" above the amount, like the other three.

### H-4 · Notifications keep arriving after sign-out
- **Page:** student sign-out (`lib/espace-device.ts:41`). Missed the first time.
- **Problem:** signing out leaves the phone subscribed to push messages (✔ sign-out never turns it off).
- **Why:** on a shared device the next person sees the previous student's notifications.
- **Fix:** turn push off before signing out, including forced sign-outs.
- **Look:** none.

## 6. New issues: medium

| ID | Screen | Problem and why it matters | Fix and visual change | Where |
|---|---|---|---|---|
| M-1 | Calendar, teacher booking | The full-page loader covers the menu and blocks quick browsing; offline it may never leave | Keep it over the calendar only | `components/Primitives/PageLoader/PageLoader.tsx` |
| M-2 | All back office, small screens | The menu drawer does not take or keep keyboard focus | Use the shared dialog behaviour | `components/Organisms/AppTopBar/OrganismAppTopBar.tsx:325` |
| M-3 | All forms | Dropdown and date errors are not announced to screen readers | Same error wiring as text fields | `components/Primitives/Dropdown/Dropdown.tsx:390` |
| M-4 | Join and register | A new account inherits the previous cart and offline door pass | Clear device data before signing in | `app/[locale]/(public)/espace/join/[token]/page.tsx:96` |
| M-5 | Offline pass | On a weak signal the app may redirect to login and erase the pass (check on a phone) | Do not redirect or erase while offline | `components/ProtectedRoute.tsx:27` |
| M-6 | Buvette, laptop | The side menu may cover the start of the cart bar (check on screen) | Offset the bar by the menu width | `app/[locale]/(espace)/espace/buvette/page.tsx:546` |
| M-7 | Till presence list | Search also matches hidden values, so "al" matches every full-day person | Search name, phone and pass only | `components/Organisms/Pos/OrganismPosPresenceList.tsx` |
| M-8 | Till presence list | A shorter list on page 2 shows "nobody" with no pager | Reset or clamp the page | `components/Organisms/OrganismTable/OrganismTable.tsx:919` |
| M-9 | Tables with photos, 1024 to 1130 px | Photos and badges sit flush and misaligned (check on screen) | Add padding from 1024 px | `components/Organisms/Pos/PosPhotoCell.tsx:11` |
| M-10 | Daily income, reservations, home, income report | A failed load shows 0 as if real | Show "—" | `private/daily-income/page.tsx:700` |
| M-11 | Recycle bin | A booking or subscription may not be named in the permanent-delete confirmation | Show room and date, or number and client | `private/recycle-bin/page.tsx:110` |

## 7. New issues: low

| ID | Screen | Problem and why it matters | Fix | Where |
|---|---|---|---|---|
| L-1 | Pill tabs, dark | Unselected text is 3.74:1 | Lighter grey | `components/Primitives/Tabs/Tabs.tsx:14` |
| L-2 | Newsletter link and image dialogs | Labels not linked; Enter does nothing | Real form | `components/Newsletter/NewsletterBodyEditor.tsx:579` |
| L-3 | All dialogs | Page behind can scroll on touch (check on screen) | Lock scroll | `hooks/useDialog.ts` |
| L-4 | Login, shared device | Previous email can stay prefilled | Remove after use | `lib/auth-origin.ts:25` |
| L-5 | Login offline | A network error counts as a wrong password | Say there is no connection | `app/[locale]/(public)/espace/login/page.tsx:83` |
| L-6 | Password change | "Sign in again" message is likely never seen | Show it on the login page | `app/[locale]/(espace)/espace/profil/page.tsx:134` |
| L-7 | Rewards | Balance reads 0 while loading or after a failure | Skeleton, then retry | `app/[locale]/(espace)/espace/classement/page.tsx:124` |
| L-8 | Public menu | Load failure has no retry button | Add retry | `components/Organisms/Menu/MenuBrowser.tsx:171` |
| L-9 | Student notifications | Panel does not receive focus | Use the shared dialog behaviour | `components/Organisms/Espace/EspaceNotificationBell.tsx:177` |
| L-10 | Invoice totals | Drafts count in Total and Due | Exclude or say so (server) | `backend/src/component/pos/pos-invoice.service.ts:192` |
| L-11 | Till keypad | Very fast typing can lose digits (check on screen) | Treat as a scan only after 3 keys | `components/Organisms/Pos/PosNumpad.tsx:46` |
| L-12 | Payment screen | A barcode scan can press the focused button (check; raise if it validates a sale) | Swallow scans there too | `app/[locale]/(pos)/caisse/register/page.tsx:237` |
| L-13 | Collect payment | Shows an empty name and 0 while loading | Wait for the client | `components/Modals/PosCreditPaymentModal/PosCreditPaymentModal.tsx:119` |
| L-14 | Announcements, messages, feedback, bell | A failed load reads as "empty" | Error with retry | `private/feedback/page.tsx:255` |
| L-15 | Daily income search | "1200" does not match "1 200,000" | Also match the raw number | `private/daily-income/page.tsx:279` |
| L-16 | Calendar, Arabic | Left and Right shortcuts are not mirrored | Swap in right-to-left | `private/calendar/page.tsx:638` |
| L-17 | Calendar, touch | Drag hint shown though drag does not work | Show for mouse only | `private/calendar/page.tsx:1064` |
| L-18 | Week view below 1131 px | Long scroll through empty days (check on screen) | Collapse empty days | `components/Calendar/WeekView.tsx:76` |
| L-19 | Reservation report | Unlabelled filter; "no rooms configured" when none match | Label and "no results" | `components/Organisms/Reports/ReservationReport.tsx:401` |
| L-20 | Newsletter recipients | 16 px remove button, unlabelled search | Bigger target, label | `components/Newsletter/NewsletterRecipientPicker.tsx:133` |
| L-21 | Clients and products | Search field has a placeholder but no name ✔ | Add a label | `private/caisse/clients/page.tsx:337` |
| L-22 | Table headers (reservations, audit, students, clients, users, presence) | Sort buttons are under 24 px ✔ | Taller hit area | `components/Organisms/OrganismTable/OrganismTable.tsx` |
| L-23 | Code | The old day timeline is no longer used by any page ✔ | Delete it when sure | `components/Calendar/DayRoomTimeline.tsx` |

## 8. Measurements

### Student pages (14 pages, 4 widths)

| Check | 8 Dec | 9 Dec |
|---|---|---|
| Page-level sideways scroll | none | none |
| Unlabelled fields | profile (8), buvette search, report form | none |
| Pages without a main heading | most | none |
| Buttons or links under 24 px | at least one | none (small inline text links remain on login and register) |
| Buttons without a name | not counted | none |

### Back office and till (empty data)

No page-level sideways scroll on any rendered screen. Findings: L-21 and L-22.

### Code, counted the same way before and after

| Measure | Before fixes | Now |
|---|---|---|
| `dark:` classes | 456 in 50 files | 13 in 3 files |
| Off-brand palette classes | 409 in 47 files | 34 in 7 files |
| `text-gray-400` / `text-gray-300` | 152 / 28 | 122 / 11 |
| Raw `<button>` / shared `Button` | 181 / 303 | 186 / 295 |
| Hand-written card shells | 123 | 120 |
| Inline styles outside primitives | 66 | 67 |
| Distinct radius / shadow classes | 12 / 14 | 12 / 14 |

The counting method differs a little from the first report, so compare only the two columns here. Type-check passes. Lint reports 11 errors and 31 warnings; the errors existed before the fixes.

**Reading:** colour and dark mode were cleaned up. Component reuse did not move: the design system proposed in section 9 of the first report has not been adopted.

## 9. Roadmap

Sizes: S = under a day, M = 1-3 days, L = about a week or more. Estimates.

### Phase 1: fix now

| Step | Work | Issues | Size |
|---|---|---|---|
| 1.1 | Invoice label, switches, report period switch | H-1 to H-3 | S |
| 1.2 | Shared student devices | H-4, M-4, M-5, L-4 | M |
| 1.3 | Presence search and paging, full-page loader | M-1, M-7, M-8 | S |
| 1.4 | No false zeros; name records before permanent delete | M-10, M-11 | S |

### Phase 2: finish the partly fixed items and accessibility

| Step | Work | Issues | Size |
|---|---|---|---|
| 2.1 | Remaining colour and contrast | V-01, V-02, V-05, V-09, L-1 | S |
| 2.2 | Drawer, field errors, labels, small targets | M-2, M-3, L-2, L-3, L-9, L-19 to L-22 | M |
| 2.3 | Unsaved-changes guard everywhere | P-12, B-16 | M |
| 2.4 | Remaining translation | P-04, E-12, L-16 | M |

### Phase 3: improvements

| Step | Work | Issues | Size |
|---|---|---|---|
| 3.1 | Tablet calendar and week view | B-05, L-17, L-18 | M |
| 3.2 | Remaining till and student polish | the other low and partly fixed items | M |
| 3.3 | Work needing the server: correct a purchase, draft totals, reset links | P-11, L-10, E-01 | M |
| 3.4 | Shared `Card`, `PageHeader`, `FilterBar`, `Button` adoption | first report, sections 8 and 9 | L |

**Recommended first step:** 1.1. It is small and removes three of the four high issues.
