# B2B Platform — Setup, Demo Data & Full-Flow Test Guide

Everything B2B (agencies → agent prices → booking requests → approval → payments → settlements)
lives in `backend/` (Express + Prisma) and two front ends:

| Audience | App | URL (dev) |
|---|---|---|
| **Staff** (agencies, agent prices, bookings, receipts, reports) | `frontend-admin/` (Vite) | http://localhost:5173 |
| **Partner agencies** (packages, booking requests, clients, payments, users and roles) | `frontend/` (Next.js), under `/b2b` | http://localhost:3000/b2b |

The partner portal signs in through Next.js route handlers that keep tokens in httpOnly cookies (scoped to `/b2b`); the browser never sees them.
An agency account that opens the staff admin panel is shown a pointer to the partner portal.
Staff work only in the admin app: `/b2b/login` refuses staff accounts, and old `/b2b/ops/*` links redirect to the matching admin page (set `ADMIN_URL` in `frontend/`).

---

## 1. One-time setup

```bash
# Postgres running locally, empty database created (see README), then:
cd backend
cp .env.example .env        # set DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET, NODE_ENV=development
npm ci
npx prisma migrate deploy   # applies the baseline migration
npx prisma generate
npx prisma db seed          # permissions + Super Admin
npm run seed:b2b-roles             # the five agency roles
npm run seed:b2b-demo       # demo agencies, users, package, departures, agent price, allotment  (dev only!)
npm run dev                 # API on http://localhost:5000
```

Staff admin app (Vite):

```bash
cd frontend-admin
cp .env.example .env        # VITE_API_URL=http://localhost:5000/api, VITE_PARTNER_PORTAL_URL=http://localhost:3000/b2b/login
npm ci && npm run dev       # http://localhost:5173
```

Partner portal (Next.js public site):

```bash
cd frontend
cp .env.example .env.local  # API_URL=http://localhost:5000/api (server-side) is what the portal uses; ADMIN_URL=http://localhost:5173 receives old staff links
npm ci && npm run dev       # http://localhost:3000  →  portal at /b2b
```

`seed:b2b-demo` is idempotent — run it again any time; existing demo records are left alone. **Never run it in production.**

## 2. Accounts

| Who | Email | Password | Sign in at |
|---|---|---|---|
| Staff (Super Admin) | `superadmin@example.local` | `SuperAdmin@1234` | Admin app `/login` → lands on **All Packages** |
| Agency admin — Himalaya Travels | `admin@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Booking agent | `agent@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Finance manager | `finance@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Sales (read-only) | `sales@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Tour operator | `operator@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Agency admin — suspended agency | `admin@everest-new.example` | `Demo@1234` | `/b2b` (limited) |
| Staff — finance | `b2b.finance@example.local` | `Demo@1234` | Admin app `/login` |
| Staff — operations | `b2b.ops@example.local` | `Demo@1234` | Admin app `/login` |

### What the demo seed creates

- **Himalaya Travels** (`DEMO-ACTIVE`): an **agent price of $700/pax** on the demo package, and a **4-seat allotment**
  on the 10-seat departure. One user per built-in role so you can test permissions.
- **Everest New Agency** (`DEMO-SUSPENDED`): a suspended agency.
- **Demo Package — 5 Day Himalayan Journey** (list $1,000, flat discount $100) with price slabs 1–2 pax $900, 3–10 pax $750 (offer), and 3 departures:

| Departure id | In | Capacity | Use it for |
|---|---|---|---|
| `demo-dep-capped` | 40 days | 10 (4 allotted to Himalaya) | allotments, availability |
| `demo-dep-open` | 60 days | untracked | bookings that should never run out |
| `demo-dep-small` | 90 days | 3 | selling out / conflict (`409`) tests |

## 3. Walkthrough in the UI

Staff screens are in the admin app, under the sidebar group **B2B**. Each person sees only the pages their role allows:

| Page | What it is for | Permission |
|---|---|---|
| **Overview** | Waiting work, money collected and owed, top agencies, seats | `read:b2b_finance` |
| **Partners** | Every agency; open one for everything about it (below) | `read:b2b_partner` |
| **Bookings** | Approvals, change requests, amendments, all bookings; *By travel date* shows who travels next | `read:b2b_booking` |
| **Departures** | Seats, traveller readiness, manifest CSV | `read:b2b_booking` (editing seats: `update:travel`) |
| **Allotments** (not in the sidebar; open `/b2b/allotments`) | Seats held for one agency | `read:b2b_allotment` |
| **Payment receipts** | Transfers waiting to be verified | `read:b2b_finance` |
| **Settlements** | What each agency paid in a period and owes now | `read:b2b_finance` |
| **Audit log** | Who did what | `read:activity-log` |

An agency's page has the tabs **Overview, Bookings, Amount due, Payments, Statement, Pricing, Documents, Users, Activity**, limited to that agency.
"Overdue" means the trip has started and the booking is still not fully paid. Partner screens are in the Next.js portal at `/b2b`. Sign out between roles (top right).

### A. A new agency
Agencies cannot register themselves: staff create them.
1. In the admin app, as **superadmin** → **B2B → Partners → Create agency** (permission `create:b2b_partner`). The agency starts **Active**.
2. Its first admin is emailed a temporary password, valid 72 hours. If email isn't set up, the password is shown once on the confirmation screen.
3. Sign in at `/b2b/login` with it: nothing else opens until the admin chooses their own password.
4. On the agency's page: set its **Pricing**, add **Documents**, then try **Suspend**. Its users keep their sign-in but get `403` on everything except their agency's status.
5. As the agency's admin, in the portal: **Agency profile → Documents → Upload a document** (name + PDF/JPG/PNG/WebP, max 10 MB). It shows as *Pending* there and on the agency's **Documents** tab in the admin app, where staff **Verify** or **Reject** it. Other roles and suspended agencies can't upload.

### B. Booking request (portal, as `agent@himalaya-travels.example`)
1. **Packages → Demo Package.** Pick the first departure (`demo-dep-capped`) and 2 travellers: total **$1,400**, availability *4* (the agency's allotment).
2. Continue to checkout, fill in both travellers and submit. You get a `BA-<number>` reference; status *Pending approval*, no seats taken, nothing due.
3. A **custom request** (dates that are not on the list) is made from the package list. Its start date can't be in the past.

### C. Cancellation & amendment
1. On the booking: **Cancel booking** → the seats are released and anything still due is cleared. There is no penalty and no refund;
   payments already received stay on the booking.
2. Make another booking, then **Request amendment** (change pax or traveller details). Status becomes *Amendment requested*.
3. Staff: **B2B → Bookings → Amendments → Review → Approve amendment**. The new price changes the amount due; payments already received are not refunded.

### D. Approval
1. Staff: **B2B → Bookings → Needs approval → Approve** (or **Reject** with a reason). Seats are taken and the price becomes due on approval.
2. Approval is refused (`409`) when seats have run out, or the departure was cancelled or has already left. Staff may still approve onto a *closed* or *full* departure if seats remain.
3. A custom request needs the agreed net price to be approved.

### E. Paying a booking
Every booking starts **Unpaid** and is paid on its own, by bank transfer, in full or in installments.
1. As `finance@himalaya-travels.example` (or an agency admin): **Payments → Pay** next to the booking, or open the booking → **Pay this booking**.
   Pick the method, enter the reference (UTR / control number) and the amount, attach a receipt (PDF/JPG/PNG/WebP, ≤ 10 MB) and submit it.
   The receipt shows as waiting for verification; the amount due does **not** change yet.
2. Staff: **B2B → Payment receipts** → **Review** → check the receipt, set *Amount received*
   (less than submitted = part received) → **Approve and apply to booking**, or **Reject** with a reason the agent will see.
3. The booking's amount due goes down by the approved amount, and it becomes *Partly paid* or *Paid*.

The same method + reference can't be submitted twice (a rejected one can be resubmitted). Max 10 receipts waiting per agency.
Receipts waiting for review count towards the balance, so together they can't exceed what is due.
Set `B2B_PAYMENT_INSTRUCTIONS` (bank details etc.) to show them on the form.

**Custom bookings are not paid here:** once approved they don't appear in the amount due and don't accept receipts. Collect that money outside the portal.

### F. Settlements & statement
- Agency admin / finance: **Settlements**. Staff: **B2B → Settlements** → **Statement**, or the agency's *Statement* tab. Both show the same figures.
- **Account activity** lists each approved booking, price change, verified payment and cancellation with a running balance: opening + charged + adjustments − received = closing. Up to today, closing equals the amount due. Each currency has its own account.
- **Payment receipts** lists every receipt sent or decided in the period: verified, pending and rejected (with the reason). Pending and rejected ones never change the balance. Only staff see who reviewed a receipt.
- A price cut below what was paid shows as **Credit held** (not deducted from other bookings). Money kept on a cancelled booking shows as **Payments retained**.
- **Download CSV** has the account lines and the receipts; **Print / save as PDF** prints everything. Dates are in UTC. Custom bookings are not included.

### G. Booking status and payment
1. Every booking waits in **Pending approval**. Seats are taken and the price becomes due (**Unpaid**) when staff approve it. There is no instant booking.
2. Booking status and payment status are separate. Statuses: Pending approval → (Changes requested) → Confirmed → (Amendment requested) → Completed, or Cancelled. Payment: Unpaid / Partly paid / Paid.
3. A booking is marked **Completed** after its trip ends. Staff can run that sweep now: `POST /api/admin/b2b/bookings/sweep` (the scheduler runs it every 10 minutes).
4. Cancelling a part-paid booking clears what is still due and keeps the payments received. An agency can't cancel a confirmed booking after its departure date; staff can.

### H. Pilgrim details & documents
- **Required to book** (departures and custom requests): each traveller's mobile number, passport / ID number and **passport document** (photo page; PDF/JPG/PNG/WebP, max 10 MB). Indian nationals can upload an ID proof instead, except on strict trips. Other documents are optional.
- Staff **can't approve** a booking or custom request until every traveller has that document (`409`). The agency can add it on the booking page, and replace it, but not remove it.
- Booking → **Travellers**: *Edit details* (DOB, passport/ID no., expiry, emergency contact, dietary) and *Upload* (passport front/back, photo, ID proof, medical certificate). Details can be completed after booking, up to departure.
- Rules: a passport must be valid **6 months after the trip ends** (blocked, also when a booking moves to a later departure); Kailash-type trips need passport front + back + photo and warn at age 70+; Indian nationals can use an ID proof on other trips. "Strict" trips are those whose title contains a word from `B2B_STRICT_PACKAGE_KEYWORDS` (default `kailash`).
- **Clients** (sidebar) lists pilgrims already booked (IDs masked); on checkout use *Fill from saved client*.
- Staff see the same checklist on the booking's page; **Departures** shows *travellers ready* per departure and downloads the manifest CSV.

### I. Documents
Booking → **Documents** (opens a print page — use *Print / save as PDF*): **Confirmation** (client-facing, agent letterhead, client price only), **Invoice** (company → agency, net price + payments + balance), **Travel voucher** (only once paid in full), and a **receipt** per payment.

### J. Staff reports
- **B2B → Overview**: receipts and bookings waiting, collected, owed, top agencies, seats on the next departures.
- **Bookings → Export CSV**, **Departures → Manifest**, agency → **Statement → Download CSV**, **Audit log → Export CSV**.

### K. Password reset (staff-issued — agencies cannot reset their own)
Agency users have **no self-service "forgot password"**. They ask their agency admin or our team; **staff** open **B2B → Partners → the agency → Users → Reset password**, copy the one-time link (valid 24 hours, shown once; also emailed if SMTP is set; a new link voids any earlier one) and pass it on. The user opens it (`B2B_PORTAL_URL/b2b/reset-password?token=…`), chooses a password, and signs in. Every password field in the portal has a show/hide eye.
Changing or resetting a password signs the user out of their other sessions (within 15 minutes, when the short-lived access token runs out).

### L. Who sees which bookings
- Bookings belong to the agency: **every user of an agency sees all of that agency's bookings** (list, detail, dashboard dues, saved clients). There is no per-user booking visibility setting. Another agency's booking is a 404.
- Roles still decide what a user can *do* (e.g. only admin/finance pay; only admin/booking agent book). A custom role without *View catalogue, bookings and clients* can't open bookings or clients; one with a finance permission still sees bookings, because Payments lists them.

### M. Request changes · staff filters
- **Request changes** (open the booking → *Request changes*): the booking becomes **Changes requested**, the agency sees your note, edits pilgrim details, and clicks **Resubmit for approval** (back to *Pending approval*). You can't approve while it waits; you can still reject it, and the agency can cancel it. Tab **Waiting on agency** lists them.
- **Bookings → All bookings** filters: agency, package, payment status, created from/to (plus status, search). A booking's page has **Print**.

## 4. Same flow with curl

```bash
API=http://localhost:5000/api
login() { curl -s $API/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$2\"}" | jq -r .data.accessToken; }
H() { echo "Authorization: Bearer $1"; }
A=$(login admin@himalaya-travels.example 'Demo@1234')
STAFF=$(login superadmin@example.local 'SuperAdmin@1234')

# amount due, packages, quote
curl -s $API/b2b/dues -H "$(H $A)" | jq .data
curl -s $API/b2b/packages -H "$(H $A)" | jq '.data.items[0].rate'
curl -s $API/b2b/pricing/quote -H "$(H $A)" -H 'Content-Type: application/json' \
  -d '{"packageId":"demo-b2b-package","departureId":"demo-dep-capped","paxCount":2}' | jq .data

# request a booking (staff approve it)
curl -s $API/b2b/bookings/on-request -H "$(H $A)" -H 'Content-Type: application/json' -d '{
  "kind":"DEPARTURE","departureId":"demo-dep-capped","paxCount":2,
  "travellers":[{"fullName":"Guest One","email":"g1@example.com","nationality":"Nepali","countryCode":"977","isLead":true},
                {"fullName":"Guest Two","email":"g2@example.com","nationality":"Nepali","countryCode":"977"}]}' | jq '.data|{reference,b2bStatus,paymentStatus,netPayable,amountPaid}'

# staff: pending queue, approve, settlements
curl -s "$API/admin/b2b/bookings?status=PENDING_APPROVAL" -H "$(H $STAFF)" | jq '.data.items[].reference'
# curl -s -X POST $API/admin/b2b/bookings/<id>/approve -H "$(H $STAFF)" -H 'Content-Type: application/json' -d '{}'
curl -s "$API/admin/b2b/settlements" -H "$(H $STAFF)" | jq .data
```

Endpoint map: partner `/api/b2b/*`, staff `/api/admin/b2b/*`.

## 5. Things worth checking on purpose

| Test | Expected |
|---|---|
| Approve more seats than are left on `demo-dep-small` | `409`, nothing changes |
| Approve 10 one-seat requests at once on a 3-seat departure | exactly 3 succeed, the rest `409` |
| Submit two receipts for the full balance at once | one `201`, the other `409` |
| 20 wrong passwords for one account | then `429` for 15 minutes, other accounts unaffected |
| Cancel the same booking twice | second call `409` |
| Approve the same receipt twice | applied to the booking once |
| Agency A reads agency B's booking by id | `404` |
| Agency user calls `/api/admin/b2b/*` | `403` |
| Suspended agency | operational routes `403`, `GET /api/b2b/partner/me` still works |

## 6. Useful environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` | required |
| `B2B_STRICT_PACKAGE_KEYWORDS`, `B2B_AGE_WARNING` | which trips need passport back page + age check (default `kailash`, age 70) |
| `B2B_PORTAL_URL` | base URL used in password-reset emails |
| `NEXT_PUBLIC_COMPANY_NAME` / `_EMAIL` / `_PHONE` / `_ADDRESS` / `_EMERGENCY` | operator details printed on invoices, receipts and vouchers |
| `B2B_PAYMENT_INSTRUCTIONS` | text shown to agents on the payment form (bank account, UPI id, …) |
| `PACO_*` | card gateway (see `.env.example`); the B2B portal does not use it |
| `SMTP_*`, `BOOKING_ADMIN_EMAIL` | outgoing email: temporary passwords, reset links, payment and booking notices (skipped when unset) |

## 7. Reset everything

```bash
cd backend && npx prisma migrate reset --force   # wipes the DB, re-applies the baseline, runs prisma db seed
npm run seed:b2b-roles && npm run seed:b2b-demo
```

## 8. Troubleshooting

- **Partner login on the admin app shows "Partner accounts use the partner portal"** — expected; agencies sign in at `/b2b`. Staff accounts signing in at `/b2b/login` are refused and told to use the admin app.
- **Portal shows "Please sign in" repeatedly** — cookies are scoped to `/b2b`; check the Next app can reach the API (`API_URL`) and that the API is running.
- **"Partner account is not active"** — the agency is suspended; reactivate it from **B2B → Partners**.
- **Packages list is empty** — run `npm run seed:b2b-demo`; the package must be active and have a future departure.
- **"Too many attempts" at sign-in** — 20 wrong passwords for that account in 15 minutes. Wait, or restart the API in dev.
