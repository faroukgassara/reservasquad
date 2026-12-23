# Reserva Squad: strategic audit and roadmap

22 December 2026 · Biblio Squad, Sfax

This file answers one question: **how can the app bring more people to Biblio Squad, and bring them back?**

**Changed on 23 December 2026.** The owner saw the "Marketing" module and chose not to keep it. The list of people to win back (F1), the key figures (F4) and the source of each client are removed. The list "to do today" of the home page (F5) is removed too, and so is the card "Links to share" of the visit requests. The visit requests themselves (F3) stay, in Administration, Settings. Sections 1 to 9 keep the audit as it was written. Sections 10 and 11 say what is true now.

**How it was made.** I read the code of the app, opened its main screens on a private copy with invented customers (computer and phone, French, English and Arabic), read the public website bibliosquad.com, looked for competitors in Sfax, and measured totals on the database of the development settings (reading only, no names). That database is a copy: the online app has its own, which I cannot reach, so today's figures can differ.

**What is not in this file.** The repository can be read by other people, so real sales figures, customer figures and security details were given to the owner directly. Where a decision rests on them, it says "measured".

**Words used.** *Pass* = subscription (7, 14, 30, 90 days…). *Day entry* = half-day or full day paid at the till. *Desk* = the person at the reception.

---

## 1. Summary

The app is strong at **running** the place: till, passes, rooms, invoices, credit, student space, rewards. It is weak at **growing** it.

1. **A stranger meets a locked door.** The address of the app opens the staff login. No page explains what Biblio Squad is, what it costs or how to come a first time. The public website exists, but its only action is "call", and it does not show the 7-day pass, which is the pass people buy most.
2. **Nobody is followed after they leave.** The app reminds people before a pass ends, then says nothing more. Measured: those who come back mostly do it within a week, alone. The others are many, and they were never contacted. Most of them left just after the summer exams.
3. **The owner cannot see growth.** The reports show money. They do not show new customers, returning customers, where people come from, or how full the rooms are.
4. **Good tools are not used.** Newsletters, push messages, pop-ups and referral exist and are almost never used. The problem is not a missing tool. It is that nothing tells the owner *who* to contact, *when* and *with which words*.

**The plan in one line:** make coming the first time easy, follow up the people who stopped, and show the owner each morning what to do.

What I advise **not** to do now: a second website, paid advertising, more games, promo codes, artificial intelligence, a native phone app, a bigger server architecture. Section 9.4 says why.

---

## 2. Current state

### 2.1 The two public addresses

| Address | What it is | Who runs it |
|---|---|---|
| bibliosquad.com | WordPress website in three languages: rooms, prices, gallery, contact | Outside this project |
| The app (Reserva Squad) | Staff tools, teacher portal, student space, café menu | This repository |

### 2.2 The app

| Part | What it does today | Who |
|---|---|---|
| Reservations | Calendar (day, week, month), room search, recurring series, conflict refused by the database itself, paid or unpaid, reports, PDF | Staff |
| Till | Sales, payments, refunds, sessions, stock, customer screen, bar codes | Staff |
| Passes | Sale, renewal, expiry reminders, presence by QR code, statistics | Admin |
| Clients | Accounts, credit, orders, invoices, phone export | Admin |
| Income | Daily income from the till, charges, split, statistics, PDF | Admin |
| Student space | Pass QR, points, shop, wheel, rankings, games, stories, messages, room booking, café orders, referral, complaints | Students |
| Teacher portal | Own bookings and history | Teachers |
| Communication | Newsletters with audiences, scheduled push, pop-ups, Google review requests | Admin |
| Control | Roles, history log, recycle bin, opening calendar | Admin |

**Size:** 63 database tables, 331 server actions, 79 pages, 218 components, 3,371 texts in each language (none missing).

**Architecture:** one NestJS server, one PostgreSQL database, one Next.js site. This is right for the size of the business. It does not need to become more complicated.

### 2.3 Rules that must not change

- A person has one pass at a time, and a renewal starts after the current one.
- Two bookings can never overlap in the same room.
- A closed till session writes the income of the day.
- Money is counted with three decimals. The day is the day in Tunis.
- Students and teachers only reach their own data.
- Points come from real purchases. Game points have no link with them.

---

## 3. Marketing audit

### 3.1 Who comes, and what they need

| Audience | What they want | What stops them | What Biblio Squad can answer |
|---|---|---|---|
| University students | A calm place, near friends, cheap | "I can study at home for free" | A pass from 4 DT a day (7 days at 28 DT), open late, study with a group |
| BAC pupils | Discipline before the exam, safe for the parents | Parents decide and pay | Fixed hours, a serious place, clear prices to show the parents |
| Medical students and interns | Very long sessions, late hours, regularity | Tiredness, noise at home, short nights | Monthly pass, open until midnight, other people with the same goal |
| Freelancers and remote workers | Good Wi-Fi, a table, a place to call | They do not know the word "coworking" | Day entry without contract, coffee on site, a meeting room by the hour |
| Entrepreneurs, small companies | An address, a place to meet a client | Regular offices cost too much | Room by the hour, business address (sold on the website) |
| Teachers and trainers | A room ready to teach in, for a fair price | Finding students, unclear prices | Rooms of 12 and 18 places, booking online |
| Associations, groups | A room for one evening | They do not think of it | Same rooms, evenings are free |

**Biggest marketing problem:** most people in Sfax do not search for "coworking". They search for *a calm place to revise* or *a room for a course*. The words must start from their problem.

### 3.2 Strengths to use

- Clear and low prices. The only other places found online in Sfax are business centres that cost several times more per day.
- Open every day until midnight (public hours on the website).
- A café, printing and rooms in the same place.
- A real community inside the app: rankings, stories, messages, referral.
- A Google profile, and a review request already built in the app.

### 3.3 Weaknesses

| # | Weakness | Why it costs customers |
|---|---|---|
| M1 | The app address opens the staff login | A person who follows a shared link leaves |
| M2 | No page in the app gives prices, hours or place | Posts and stories have nowhere to send people |
| M3 | Shared links have no title, text or picture | A link sent on WhatsApp looks empty or suspect |
| M4 | The website's only action is "call" | Students prefer to write. After closing time, nobody can ask |
| M5 | The website does not show the 7 and 14 day passes | The most bought offer is invisible |
| M6 | The same message for every audience | A freelancer and a BAC pupil read the same sentence |
| M7 | Different phone numbers on the website and in the app | People write to a number nobody reads |
| M8 | Nobody asks "how did you find us?" | It is impossible to know which post or poster works |
| M9 | No follow-up after a pass ends | The cheapest customers to win are lost in silence |
| M10 | Day visitors are unknown | They are most of the visits. Nobody can invite them again |

---

## 4. Customer acquisition: the journey, step by step

| Step | What happens today | Where people are lost | Answer |
|---|---|---|---|
| Discovery | Google, Instagram, friends, walking past | Nothing says which one works | Links that carry their source (F3) |
| Visit online | Website, or the staff login | Login page, "call" only | First-visit page (F2) |
| Understanding | Long texts on the website | "What is coworking? Is it for me?" | One line per audience (F2) |
| Interest | Prices partly shown | 7 days at 28 DT is missing | Live prices with the price per day (F2) |
| First visit | Walk in, or phone | No date, no reminder, no welcome | Visit request with an answer on WhatsApp (F3) |
| Purchase | At the till | Selling a pass takes about 12 actions on 3 screens | Sell a pass from the till (F9) |
| Return | Reminder before the end | Nothing after the end | Win-back list (F1) |
| Loyalty | Points, wheel, referral, games | Referral is almost unknown | Mention it in the win-back message and at the desk |

### 4.1 Seasons

| When | Who | What to do | When to prepare |
|---|---|---|---|
| January | University and medical exams | Contact everybody who revised here in May and June | Last week of December |
| Ramadan | Evening workers, students at night | Night hours, already in the opening calendar | Two weeks before |
| April to June | BAC and final exams: the busiest time | Page for parents, 30-day pass, bring a friend | March |
| July and August | Almost empty | Trainers, summer courses, freelancers | June |
| September | New students arrive in Sfax | First visit, student clubs | August |

### 4.2 Free channels, by value

1. **People who already came.** Highest value, no cost, never used until now.
2. **Google Maps.** Photos, hours, answers to reviews, link to the first-visit page.
3. **Friends.** The referral exists. It needs to be said at the right moment.
4. **WhatsApp and Instagram.** Useful once links lead to a real page.
5. **Faculties, student clubs, training centres.** One clear page to send them.

---

## 5. Website audit

### 5.1 bibliosquad.com

**Good:** three languages, titles and descriptions for "coworking Sfax", pages for rooms and business address, map, WhatsApp button, business information for Google.

**To correct (outside this project, by the person who runs WordPress):**

| Problem | Correction | Value |
|---|---|---|
| Price buttons say only "call" | Link them to the first-visit page | High |
| 7 and 14 day passes are missing | Add "7 days, 28 DT, 4 DT a day" first | High |
| Several phone numbers | Keep one number everywhere | High |
| Half-day and full day both say "popular" | Keep one highlight | Low |
| Repeated keywords in the texts | One idea per paragraph, in the reader's words | Medium |
| A large empty area before the first photo on phones | Move the photo up | Medium |
| Very small picture when the link is shared | A picture of 1200 × 630 | Medium |
| Many pictures without a description | Describe them | Low |

### 5.2 Do we need a new public website?

**No.** The WordPress site is already known by Google. A second website would compete with it and cost time to maintain. What is missing is **one page that turns interest into a visit**, connected to live prices, hours and rooms. This page belongs in the app, because only the app knows them.

---

## 6. Application audit

### 6.1 Already there (do not build again)

Referral with points, points shop, wheel, rankings, games, stories, messages, Google review request and poster, newsletters by audience with unsubscribe, scheduled push, pop-ups, pass-ending reminders, complaints, opening calendar, product statistics, pass statistics, phone export, history log, recycle bin.

### 6.2 Asked for, and what I found

| Idea | Exists? | Decision |
|---|---|---|
| Referral system | Yes | Use it, do not rebuild |
| Loyalty points and rewards | Yes | Keep |
| Customer feedback | Yes (complaints, Google review) | Keep |
| Newsletter, announcements | Yes | Keep, group them in one place later |
| Reactivation campaigns | **No** | **Build first (F1)** |
| Public offer page | **No** | **Build (F2)** |
| First-visit tracking, sources | **No** | **Build (F3)** |
| Conversion and campaign results | **No** | **Build with F1, F3 and F4** |
| Customer segments | Partly (newsletter audiences) | Covered by F1 and F4 |
| WhatsApp | **No** | Free `wa.me` links, no paid service |
| Promo codes | No | Not now, see 9.4 |
| Testimonials | No | Google reviews do it better and cannot be invented |

### 6.3 Screens checked

| Screen | Finding | Priority |
|---|---|---|
| App address, signed out | Staff login, nothing about the place | P1 |
| Student sign-up | Seven fields. Fine for a student, too much for a curious person | P1, by F2 |
| Home page | Six cards with few figures. No comparison, nothing to do, nobody waiting | P1 |
| Home page when a call fails | Says "closed" or "0" instead of "unknown" | P1 |
| Client page | Opens on an empty credit table. Never says what the person spent or when they last came | P1 |
| Clients on a phone | Four large credit boxes before the first name | P2 |
| Passes on a phone | Shows a number and a price. The name is hidden behind "show details" | P1 |
| Reservation reports | Compares an unfinished year, or next year's few bookings, with a full year: "−88 %" in December | P1 |
| Rooms | Number, capacity, price. No use, no picture | P1 (use), P2 (pictures) |
| Calendar | Clear and complete | Keep |
| Daily income | Clear. "All time" first, the month would be more useful | P3 |
| Student space | Complete. The expired pass message is good | Keep |
| Arabic | Right-to-left layout correct on the screens checked | Keep |

---

## 7. UI/UX audit

**Good:** one set of components, light and dark mode, lists that become cards on phones, dialogs usable with the keyboard, no sideways scrolling on the screens checked, texts complete in three languages.

| # | Problem | Correction | Priority |
|---|---|---|---|
| U1 | The most important information is hidden on phone lists | Name and state first | P1 |
| U2 | Figures without comparison ("this month: X") | Compare with the same days last year | P1 |
| U3 | Failure shown as zero | Show "—" when the figure is unknown | P1 |
| U4 | Selling a pass is long | One button in the till | P2 |
| U5 | The desk can open clients and passes by address, but the menu hides them | Decide the rule, then make menu and access agree | P2, needs a decision |
| U6 | Communication tools are in three places | One place | P2 |
| U7 | Lists forget filters when you go back | Keep them in the address, as some lists already do | P2 |
| U8 | Some server messages are in English | Translate them on the screen | P2 |
| U9 | A product disappears when its stock is 0 | Show "sold out" first | P2 |

---

## 8. Management, operations and technical audit

### 8.1 Running the place

| # | Weakness | Effect | Priority |
|---|---|---|---|
| O1 | Nothing says what needs attention today | Six screens to open each morning | P1 |
| O2 | Room use is not measured | Nobody sees that mornings and evenings are nearly empty | P1 |
| O3 | No list of people who stopped coming | Lost income | P1 |
| O4 | Most sales are not linked to a person | Loyalty and retention are seen for pass holders only | P2 |
| O5 | The day's income can be typed although the till already sent it | Same money counted twice | P1 |
| O6 | A till day with more refunds than sales is ignored | The month looks better than it is | P2 |
| O7 | Two credit notes can be made for one invoice | Wrong accounts | P2 |
| O8 | A series of bookings stops at the first conflict | Long work for the desk | P2 |
| O9 | No export for the accountant | Work by hand each month | P2 |

### 8.2 Technical state

**Good:** 101 backend test files, 25 of them on a real database; automatic checks on GitHub; type checks clean; double sales, double bookings and rounding errors are prevented; request logs; health check; backups; limits on requests.

| # | Point | Priority |
|---|---|---|
| T1 | Three security points were given to the owner directly | P0 |
| T2 | The web server may fetch pictures from any address, and does not send protective headers | P1 |
| T3 | Almost no automatic test on the screens (10 files) | P2 |
| T4 | Development works on a shared copy of the data, so figures read there can be old | P3 |
| T5 | Sites and phones find no `robots.txt`, no `sitemap.xml`, no link preview | P1 |

---

## 9. Recommended features

Each one has the six points asked for: problem, audience, solution, expected effect, complexity, measure.

### 9.1 P1: this round

#### F1 · "À relancer": people to win back (built, then removed: see 11.1)
- **Problem:** when a pass has ended, nobody follows up. Those who return do it within a week, alone. After that, few come back without an invitation.
- **For:** former pass holders. Used by the owner, five minutes a day.
- **Solution:** a list sorted by chance of return, with the last pass, the number of passes and the last visit. One tap opens WhatsApp with a ready message. The app remembers who was contacted, by whom and when, never proposes the same person for 30 days, and respects people who refuse messages.
- **Expected effect:** the cheapest new income available. They know the place, they have paid before, and exams come back twice a year.
- **Complexity:** low. No new table: contacts are written in the history log.
- **Measure:** people contacted, people who came back within 30 days, money from their purchases. Shown on the same page.

#### F2 · First-visit page, in the app
- **Problem:** a stranger finds a login page. Posts and stories have no destination.
- **For:** people who do not know coworking, with one address per audience: students and BAC, medicine, freelancers, trainers, companies.
- **Solution:** one page in three languages, phone first: what it is, for whom, **live** prices with the price per day, rooms, today's hours, first visit in three steps, questions and answers, place, WhatsApp. Link previews, `robots.txt` and `sitemap.xml` for Google. The address of the app opens this page for strangers. Staff keep the login one tap away.
- **Expected effect:** every free post, poster and Google link gets a destination.
- **Complexity:** medium.
- **Measure:** visit requests per week, and WhatsApp messages that start with the page's text.

#### F3 · Visit requests and sources (the sources: built, then removed, see 11.1)
- **Problem:** nobody knows who wanted to come, or which channel brought them.
- **For:** strangers (form), desk (answer), owner (results).
- **Solution:** a short form (name, phone, day, profile). The desk sees the request, answers on WhatsApp, marks "came". Links carry their source (`?src=instagram`). Each new client can have one source.
- **Expected effect:** fewer lost contacts, and marketing time spent on what works.
- **Complexity:** medium. Needs two new tables.
- **Measure:** requests → visits → clients → money, for each source.

#### F4 · Growth figures (built, then removed: see 11.1)
- **Problem:** the reports show money, not customers.
- **For:** the owner, once a week.
- **Solution:** one page: new and returning customers, share who buy again within 30 days, average per customer, use of each room by part of the day, results by source.
- **Expected effect:** decisions on facts: which hours to fill, which passes to push, when to act.
- **Complexity:** medium. Uses existing data.
- **Measure:** the return rate itself. It is the figure to raise.

#### F5 · Home page: "to do today" (built, then removed: see 11.1) and comparison
- **Problem:** the owner opens six screens to know if the day is normal.
- **Solution:** a short list with only what needs action: requests waiting, people to win back, passes ending, till left open, stock, complaints. The month is compared with the same days last year.
- **Expected effect:** less forgotten money, faster answers to visitors.
- **Complexity:** low.
- **Measure:** the list is empty at the end of the day.

#### F6 · Corrections found by the audit
- Phone lists show the person first (U1). Year comparison uses the same months (6.3). Client page shows spending and last visit. Unknown figures show "—" (U3). Warning when the till already sent the day's income (O5). Pictures only from known addresses, and protective headers (T2).
- **Expected effect:** the owner can trust the figures. **Complexity:** low. **Measure:** no more false alarms.

### 9.2 P2: next

| # | Feature | Problem | For | Effect | Complexity | Measure |
|---|---|---|---|---|---|---|
| F7 | Name day visitors at the till, in one tap | They are most visits and are unknown | Desk | Points and the client page work for them too | Medium | Share of sales with a known person |
| F8 | One place for communication, with the exam calendar | Tools exist and are not used | Owner | Regular contact with customers | Medium | Messages sent, returns after them |
| F9 | Sell a pass from the till | About 12 actions, 3 screens | Desk | Shorter queue | Medium | Actions per sale |
| F10 | Booking reminder the day before | Forgotten bookings block a room | Teachers, students | Fewer empty rooms | Low | Cancelled or missed bookings. Count them first |
| F11 | Trainers' offer: pictures of the rooms, public free hours | Rooms are empty in the morning and evening | Teachers, associations | Income from empty hours | Medium | Hours booked before 14:00 and after 18:00 |
| F12 | Evening summary by e-mail | The owner is not always there | Owner | Problems seen the same evening | Low | Read each day |
| F13 | Accountant export | Work by hand | Owner, accountant | Hours saved each month | Medium | Time spent |
| F14 | Corrections O6, O7, O8, U5, U7, U8, U9 | See above | Staff | Correct accounts, less friction | Low to medium | No correction by hand |

### 9.3 P3: later

| Feature | Why later |
|---|---|
| Online payment | Needs a contract with a payment company and has fees. First visits and passes work with payment at the desk |
| Live "places free" | Needs reliable presence scans. Today too few people scan |
| Waiting list for rooms | Rooms are far from full |
| Search everywhere (Ctrl+K) | Comfort, not growth |
| Shopping list for the café | Useful, small effect |

### 9.4 Not recommended, and why

| Idea | Reason |
|---|---|
| A second website | Competes with the one Google already knows |
| Promo codes | Small amounts and few known customers. A discount given on WhatsApp to the right person costs less and is simpler. The till already accepts discounts |
| Paid advertising | The page and the follow-up must work first. Otherwise the money buys visitors who meet a closed door |
| More games | Several exist. Measure their use first |
| Invented testimonials | Dishonest, and easy to notice. Show the link to real Google reviews |
| Artificial intelligence | The questions here are answered by simple totals |
| Native phone app | The app already installs on phones from the browser |
| Several servers or services | One server is enough, and the current limits and live messages rely on it |

---

## 10. Prioritized roadmap

### 10.1 Priorities: effect against effort

| Priority | What | Effect | Effort | Depends on |
|---|---|---|---|---|
| **P0** | T1 security points | Very high | Low | The owner |
| **P0** | One phone number everywhere (M7) | High | Very low | The owner |
| **P1** | F2 first-visit page | Very high | Medium | Nothing |
| **P1** | F3 visit requests | High | Medium | F2, a new table |
| **P1** | F5 comparison of the month | Medium | Low | Nothing |
| **P1** | F6 corrections | Medium | Low | Nothing |
| **P2** | F7, F9 till | High | Medium | A decision on what the desk may do |
| **P2** | F8, F10, F11, F12 | Medium | Low to medium | F2 and F3 in use |
| **P2** | F13, F14 | Medium | Low to medium | Accountant for the invoice rules |
| **P3** | Online payment, live places, waiting list, search | Low to medium | Medium to high | Budget, real demand |

F1, F4 and the "to do today" part of F5 left this list on 23 December 2026: the owner does not want them.

### 10.2 Order of work

1. **Now, before the January exams:** F2, F3, F5 and F6. Built, see 11.
2. **January:** share the public page, answer every request the same day.
3. **February to March, before the BAC season:** F7, F8, F9. Change the website buttons (5.1).
4. **April to June:** measure, do not build. Compare with last year.
5. **Summer:** F11 for trainers, F13 for the accounts.

### 10.3 How we will know it works

| Figure | Where | Direction |
|---|---|---|
| Visit requests answered the same day | Settings, "Demandes de visite" | All |
| Visits made, and what these people bought | The same page, "Terminées" | Up |
| Income of the month, same days last year | Home page | Up |

---

## 11. What was built, and what remains

Written on 23 December 2026, after the first round. **Nothing is online yet.** Section 11.3 says how to switch it on.

### 11.1 Built

| # | What it does | Where | Who |
|---|---|---|---|
| F2 | First-visit page, and one page for each of five audiences, in three languages. Prices, rooms and hours come from the app, so they are never out of date. A link sent on WhatsApp or Facebook shows a title and a picture, in French. Google gets `robots.txt` and `sitemap.xml` | `/visite`, `/visite/etudiants`, … The bare address of the app opens it for a browser that never signed in | Everybody |
| F3 | Visit and room requests, answered on WhatsApp or by phone. Each one says where the person comes from when it is known (Google, Instagram…), who came, and what they bought since | Administration, Settings, "Demandes de visite" (`/settings/visits`), with a red number in the menu, a message on the screen and an e-mail | Admin |
| F5 | The income of the month, compared with the same days last year, or of the month before when last year is empty | Home page, Income card | Admin |
| F6 | The corrections below | | |

**Removed on 23 December 2026, at the owner's request:** the "Marketing" module, that is the list of people to win back (F1), the key figures (F4), and the source of each client: the question "how did you hear about us?" on the client form, and the link kept at sign-up. The list "À faire aujourd'hui" of the home page (F5) and the card "Vos liens à partager" of the visit requests went the same day. A request still says "Google" or "Instagram" when the browser of the visitor tells it.

### 11.2 Corrected

- **Phone lists** show the person and the state first: passes, sales, invoices, till sessions, clients (U1).
- **Yearly comparison** uses the year in progress and the same finished months of the year before. It no longer compares a few bookings of next year with a full year (6.3).
- **Client page** says what the person bought in total, when they last came, since when they are a client and how their pass stands. It opens on the credits only when money is owed (6.3).
- **A figure that could not be read** shows "—", not 0 (U3).
- **Day income**: the form says when the till already sent money for that day, or will send it at closing (O5).
- **Pictures** are fetched only from the app's own server, and three protective headers are sent (T2).
- **Language menu** can be used with the keyboard.
- **Three screens** went past the edge of a phone: the product page, the notifications page and the filters of the sales analysis. Found while testing, corrected.

| State | Points of this report |
|---|---|
| Done | M1, M2, M3, M6, M8 (visit requests only), U1, U2, U3, O5, T2, T5 |
| Set aside by the owner | M9, O1, O2, O3 |
| Waits for the owner | M4, M5, M7 (website, see 5.1), T1 (security), U5 (what the desk may open) |
| Still open | M10 and O4 (F7), U4 (F9), U6 (F8), O9 (F13), U7, U8, U9, O6, O7, O8 (F14), T3, T4 |

### 11.3 To switch it on

1. **Server part.** With the new code in place, in `backend/`: `npm run prisma:migrate`, then `npm run build`. The first command adds two empty tables, changes nothing else, and prepares the code that reads them: without it the build stops. One of the two (`ClientSource`) is no longer used and stays empty. Tried on a local database that already had all the earlier migrations.
2. **Website part.** In `frontend/`: `npm run build`. Then restart both programs.
   If the database must wait, run `npx prisma generate` instead of `npm run prisma:migrate`. Everything that existed keeps working, the new pages say that they wait for the database, and the public form sends people to WhatsApp.
3. **Check three settings:** `FRONT_URL`, `NEXT_PUBLIC_FRONT_URL` and `NEXT_PUBLIC_MEDIA_URL` hold the public addresses. Links in e-mails, shared pictures and the sitemap use them.
4. **Google:** send `sitemap.xml` in Search Console, and put the address of the first-visit page (`/visite`) in the Google profile.
5. **Website:** the first three lines of 5.1.
6. **Posts, stories, posters:** use the address of the first-visit page (`/visite`), or of the page for one audience.

### 11.4 Using it

| When | Who | What |
|---|---|---|
| The same day | Owner | Answer every visit request: Administration, Settings, "Demandes de visite" |

### 11.5 Limits to know

- Only the admin sees visit requests, because the page is in the settings. The desk does not.
- The public page has no link to the login of the team (removed at the owner's request). On a device that never signed in, the team opens the address of the app followed by `/login`. A device that already signed in goes there by itself.
- A sale without a name at the till stays anonymous, so the client page does not count it (F7 is the answer).
- Pressing WhatsApp or "Appeler" marks the request as answered. The app does not know that the message was sent. The state can be changed on the same line.
- "Purchases" means everything a person bought, also what is still owed on the client account. The client page shows the debt beside it.
- A visit request can be closed, not deleted. Closed ones leave the list after six months, but the name and the number stay in the database.
- At most five e-mails an hour announce new requests. The red number and the list show them all.
- The public page announces the evening half-day from 15:00. The door rule of the app accepts it from 14:00. One of them should change.
- The Arabic texts were not read by a native reader.
- The screens were checked by a script and by eye. The repository still has no automatic test of the screens themselves (T3).

### 11.6 How it was checked

| Check | Result |
|---|---|
| Backend tests without a database | 509 passed |
| Backend tests on a local database, in three time zones | 284 passed in each |
| Frontend tests | 133 passed |
| Types and code rules, both parts | No error |
| Every page opened, for each role, in French, English and Arabic, on phone and computer | No error, nothing past the edge of the screen |
| The same tour on a database without the new tables | No error |
| Every new address, asked by each role, by nobody and with a false key | Allowed, 403 or 401 as expected |
| Speed of the new addresses with 41,000 sale lines, 3,000 clients and 8,800 debts | Under 0.1 second each. The list of requests takes 0.7 second when there are 1,500 |
| Shared links read the way WhatsApp, Facebook and Google read them | French card for the first two, all languages found by Google |
| Public page while the server is stopped or silent | Stays up, without prices, with WhatsApp |
| Migration from zero, and after all the earlier ones | Applied, same as the schema |
| Second reading of all the new code, server and website apart | Defects found and corrected, limits added to 11.5 |

### 11.7 Next, in this order

1. **Use it for a month:** share the first-visit page, answer each request the same day, and look at the figures of 10.3.
2. **F7 and F9**, once it is decided what the desk may do: name the person at the till, sell a pass there.
3. **F8**, before the BAC season: one place for messages, with the exam calendar.
4. **F11** for the empty rooms: it needs real photos of the rooms.
