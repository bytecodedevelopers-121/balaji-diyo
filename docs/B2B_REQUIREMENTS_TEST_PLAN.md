# B2B Requirements Test Plan

A checklist that follows the requirements document (`B2B_Travel_Booking_Partner_Management.docx`) section by section.
Each row says what to do and what you should see. Tick **Pass** or note what went wrong.

Setup, demo accounts and longer step-by-step instructions are in [B2B_TESTING_GUIDE.md](B2B_TESTING_GUIDE.md) (§1 setup, §2 accounts).
"Guide §X" below points there.

**Before you start**
- Run the setup in Guide §1, including `npx prisma db seed` (it now also creates the **B2B Finance** and **B2B Operations** staff roles), `npm run seed:b2b-roles` and `npm run seed:b2b-demo`.
- Staff app: http://localhost:5173 · Partner portal: http://localhost:3000/b2b · Public site: http://localhost:3000
- Demo password for all agency users: `Demo@1234`. Staff: `superadmin@example.local` / `SuperAdmin@1234`.

**Out of scope for now:** online payment gateways (eSewa, Khalti, Fonepay, UPI). Document §7.1 (gateways) and the gateway parts of §7.3 aren't tested. Manual bank transfer is tested.

---

## §2 User roles and access control

Create two staff users in the admin app (**Users**): one with role **B2B Finance**, one with **B2B Operations**.

| # | Test | Expected | Pass |
|---|---|---|---|
| 2.1 | Sign in as Super Admin; open every **B2B Partners** screen | Everything is visible and editable | ☐ |
| 2.2 | Sign in as the **B2B Finance** user | Can see partners, bookings, Payment verification, Settlements, Overview; can approve a payment proof. Cannot approve/reject bookings or edit allotments | ☐ |
| 2.3 | Sign in as the **B2B Operations** user | Can approve/reject/request changes on bookings, view travellers, manage allotments and SLA tickets, download manifests. Cannot verify payments or record settlements | ☐ |
| 2.4 | Sign in to the portal as `admin@everest-new.example` (pending KYC) | Only the dashboard with a *Pending KYC* banner; no Catalog, Bookings or Wallet | ☐ |
| 2.5 | As `admin@himalaya-travels.example`, open a booking URL that belongs to Summit Credit (copy its id from the staff app) | Not found (404); no data from the other agency | ☐ |
| 2.6 | Signed out, open `http://localhost:3000/b2b/catalog` | Redirected to `/b2b/login` | ☐ |
| 2.7 | On the public site, open the demo package page | Only the public price shows; no partner/net price anywhere | ☐ |
| 2.8 | As `agent@himalaya-travels.example` (booking agent) | Sees only bookings they created; no Team, Developer or Settlements | ☐ |
| 2.9 | As `finance@himalaya-travels.example` | Sees all agency bookings, Wallet and Settlements; can pay, cannot book | ☐ |

## §3 Public website

| # | Test | Expected | Pass |
|---|---|---|---|
| 3.1 | Open the homepage | Agency intro, key destinations, featured packages | ☐ |
| 3.2 | Open the Muktinath Darshan and Kailash Yatra pages (from the Destinations menu) | Dedicated pages exist | ☐ |
| 3.3 | Open a package | Itinerary, duration, departure dates, inclusions, exclusions, public price | ☐ |
| 3.4 | Submit the inquiry / contact form | Success message; the message appears in the admin app | ☐ |
| 3.5 | Open **Partner with us** (`/company/partner-with-us`) and follow its link | Reaches the partner registration form `/b2b/register` | ☐ |
| 3.6 | Repeat 3.1–3.3 at phone and tablet widths (browser dev tools) | Layout adapts, nothing cut off | ☐ |

## §4.1 Partner registration and approval (Guide §3A, §3P, §3N)

| # | Test | Expected | Pass |
|---|---|---|---|
| 4.1 | Register a new agency at `/b2b/register` (business name, contact person, address, phone, email, registration no., KYC file) | Lands on `/b2b` with *Pending KYC* | ☐ |
| 4.2 | Staff → **Partners** → open it → verify document → **Approve & Activate** | Partner becomes Active; portal tabs appear for that agency | ☐ |
| 4.3 | Staff → **Reject** a pending partner (reason required) | Status Rejected; its users can't use the portal | ☐ |
| 4.4 | Staff → **Suspend** an active partner, then reactivate | Suspended users get blocked; reactivation restores access | ☐ |
| 4.5 | Staff → **Create agency** directly | Agency starts Active; a one-time setup link is shown once | ☐ |
| 4.6 | Open the setup link, set a password, sign in | Unique login works for that agency only | ☐ |
| 4.7 | Partner profile (staff partner detail, portal **My account**) | Business name, contact person, address, phone, email, registration details shown | ☐ |

## §4.2 Partner dashboard

| # | Test | Expected | Pass |
|---|---|---|---|
| 4.8 | As Himalaya admin → **Catalog** | Packages with departure dates and availability | ☐ |
| 4.9 | Open the demo package | Shows *your* price (NET $700 contract), not the public price | ☐ |
| 4.10 | Create a booking (see §6) | Booking appears under **Bookings** | ☐ |
| 4.11 | **Bookings** list | Current and previous bookings with status and payment status | ☐ |
| 4.12 | Open a booking → **Payments** | Each payment, total paid, outstanding amount | ☐ |
| 4.13 | Booking → **Documents** | Confirmation, invoice, receipt (and voucher once fully paid) open and print / save as PDF | ☐ |

## §5 Partner-specific pricing (Guide §3B)

| # | Test | Expected | Pass |
|---|---|---|---|
| 5.1 | Compare public package price with portal price for Himalaya and Summit | Public: $1,000 list. Himalaya: $700 contract. Summit: the package's all-agents price ($750). All different | ☐ |
| 5.2 | Staff → package → **Agent B2B Price** tab: change the all-agents price | Agencies without their own price see the new price on their next quote | ☐ |
| 5.3 | Staff → **Contracts**: add a contract for one agency with a future *valid from* date | Price applies only from that date (quote a departure before and after it) | ☐ |
| 5.4 | Edit a contract price | New price shows in the portal quote | ☐ |
| 5.5 | Staff → Activity log after 5.2–5.4 | Each change recorded with who and when | ☐ |
| 5.6 | Sign in as Summit Credit | Never sees Himalaya's $700 contract | ☐ |

## §6 Booking and passengers (Guide §3B–D, §3K, §3P)

| # | Test | Expected | Pass |
|---|---|---|---|
| 6.1 | Catalog → package → pick a departure → 1 traveller → book | Individual booking created with a `BA-…` reference | ☐ |
| 6.2 | Same with 4 travellers | Group booking; all 4 passengers listed | ☐ |
| 6.3 | Checkout: lead contact details + passenger details | Saved and shown on the booking | ☐ |
| 6.4 | Quote before booking | Price = partner price × pax; amount shown before submitting | ☐ |
| 6.5 | Booking → **Travellers → Upload** passport/photo | File stored; staff can open it, another agency cannot | ☐ |
| 6.6 | Kailash-type package: passport expiring within 6 months of trip end | Blocked with a clear message | ☐ |
| 6.7 | Checkout → **Submit as on-request** | Status *Pending approval*, nothing charged | ☐ |
| 6.8 | Staff → Pending approval → **Approve** | Booking confirmed; partner sees new status | ☐ |
| 6.9 | Staff → **Reject** another (with reason) | Cancelled; partner sees the reason | ☐ |
| 6.10 | Staff → **Request changes** on another | *Changes requested*; partner edits and **Resubmits**; back to *Pending approval* | ☐ |
| 6.11 | Booking record fields | Reference, partner, package, departure date, passengers, booking date, partner price, payment summary, status | ☐ |
| 6.12 | **Request amendment**; staff approves | Price difference charged/refunded; status back to Confirmed | ☐ |
| 6.13 | **Cancel booking** | Cancelled; refund per the cancellation schedule goes to the wallet | ☐ |
| 6.14 | Staff → **Departures & manifests** → download manifest CSV | Passenger list per departure | ☐ |

## §7 Payments: manual bank transfer, tracking, controls (Guide §3F, §3J)

| # | Test | Expected | Pass |
|---|---|---|---|
| 7.1 | Checkout with **Pay by transfer** | Booking *Awaiting advance*, payment *Unpaid*; required advance shown | ☐ |
| 7.2 | Booking → **I paid by transfer**: amount, reference, receipt image | Proof listed as *Awaiting verification*; balance unchanged | ☐ |
| 7.3 | Staff → **Payment verification** → Approve | Payment applied; booking Confirmed once advance is covered; payment *Partly paid* | ☐ |
| 7.4 | Submit a second proof; staff **Reject** with reason | Partner sees *Rejected* and the reason; balance unchanged | ☐ |
| 7.5 | Submit the same method + reference twice | Second one refused (duplicate) | ☐ |
| 7.6 | Payment detail | Amount, date, method, reference, status for each payment | ☐ |
| 7.7 | Staff proof detail / activity log | Shows which staff user verified it | ☐ |
| 7.8 | Booking → Documents → receipt for each payment | Receipt prints | ☐ |
| 7.9 | Pay from **wallet** (partial, then rest) | Advance, partial and full payments all work | ☐ |

## §8 Payment example

Use a booking whose total you can set to **150,000** (e.g. a contract price that gives that total, or note the actual total and scale the numbers).

| # | Test | Expected | Pass |
|---|---|---|---|
| 8.1 | Pay 50,000 (transfer, staff approves) | Paid 50,000, remaining 100,000 | ☐ |
| 8.2 | Pay 40,000 | Paid 90,000, remaining 60,000; payment status *Partly paid* | ☐ |
| 8.3 | Pay the remaining 60,000 | Paid in full; status *Paid*; travel voucher available | ☐ |

## §9 Booking and payment statuses

| # | Test | Expected | Pass |
|---|---|---|---|
| 9.1 | A booking that is Confirmed with a balance still due | Booking *Confirmed* + payment *Partly paid* shown side by side | ☐ |
| 9.2 | Overdue: in the DB set a booking's `balanceDueAt` to yesterday, then refresh | Payment shows *Overdue*; it appears under staff **Overdue** tab | ☐ |
| 9.3 | Cancel a part-paid booking | Payment *Refunded* / *Partly refunded* | ☐ |
| 9.4 | Departure date passed on a confirmed booking (move date in DB, run sweep) | Booking *Completed* | ☐ |

Status mapping: document *Inquiry / Pending* = **Pending approval**, *Processing* = **Awaiting advance / Amendment requested**. Payment *Advance due* = **Unpaid** with an advance amount due.

## §10 Admin dashboard and reports (Guide §3M)

| # | Test | Expected | Pass |
|---|---|---|---|
| 10.1 | **B2B Partners → Overview** | Partner counts, bookings, collected, receivable, overdue, awaiting verification, top agencies, departure fill | ☐ |
| 10.2 | **Bookings → All bookings** filters: agency, package, **departure**, payment status, status, created from/to | List narrows correctly for each; Departure is disabled until a package is picked | ☐ |
| 10.3 | **Bookings → Export CSV** | CSV downloads with the filtered rows | ☐ |
| 10.4 | **Departures & manifests** | Upcoming departures with passenger counts; manifest CSV | ☐ |
| 10.5 | Booking **View → Print invoice** / receipt | Print view opens | ☐ |

## §11 Data and audit

| # | Test | Expected | Pass |
|---|---|---|---|
| 11.1 | After running the tests above, open the staff **Activity log** | Partner approvals, price changes, booking decisions and payment verifications are all recorded with user and time | ☐ |

---

### Known gaps (accepted for now)
- No eSewa / Khalti / Fonepay / UPI integration (§7.1); these methods can only be recorded as manual transfers.
- Invoices and receipts are print pages (save as PDF from the browser), not generated PDF files.
- Report export is CSV only.
