# B2B Platform — Setup, Demo Data & Full-Flow Test Guide

Everything B2B (partner onboarding → pricing → holds → bookings → wallet → settlements → API keys/webhooks → SLA)
lives in `backend/` (Express + Prisma) and two front ends:

| Audience | App | URL (dev) |
|---|---|---|
| **Staff** (KYC, agent prices, bookings, wallets, receipts, reports) | `frontend-admin/` (Vite) | http://localhost:5173 |
| **Partner agencies** (register, catalog, quote/hold, bookings, wallet, team, developer) | `frontend/` (Next.js), under `/b2b` | http://localhost:3000/b2b |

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
npm run seed:b2b-demo       # demo partners, users, package, departures, contract, allotment  (dev only!)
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
| Agency admin — wallet agency | `admin@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Booking agent | `agent@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Finance manager | `finance@himalaya-travels.example` | `Demo@1234` | `/b2b` (Next.js) |
| Agency admin — credit-line agency | `admin@summit-credit.example` | `Demo@1234` | `/b2b` (Next.js) |
| Agency admin — still pending KYC | `admin@everest-new.example` | `Demo@1234` | `/b2b` (limited) |

### What the demo seed creates

- **Himalaya Travels** (`DEMO-ACTIVE`): wallet **$10,000**, a **NET $700/pax contract** on the demo package, and a **4-seat allotment**
  on the 10-seat departure. Three roles so you can test permissions.
- **Everest New Agency** (`DEMO-PENDING`): waiting in the KYC queue.
- **Demo Package — 5 Day Himalayan Journey** (list $1,000, flat discount $100) with price slabs 1–2 pax $900, 3–10 pax $750 (offer), and 3 departures:

| Departure id | In | Capacity | Use it for |
|---|---|---|---|
| `demo-dep-capped` | 40 days | 10 (4 allotted to Himalaya) | holds, allotments, availability |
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
| **Wallets** | Balance and dues of every agency, all wallet movements | `read:b2b_finance` |
| **Payment receipts** | Transfers waiting to be verified | `read:b2b_finance` |
| **Settlements** | Wallet movement per agency for a period | `read:b2b_finance` |
| **Audit log** | Who did what | `read:activity-log` |

An agency's page has the tabs **Overview, Bookings, Amount due, Wallet, Payments, Statement, Pricing, Documents, Users, Activity**, limited to that agency.
"Overdue" means the trip has started and the booking is still not fully paid. Partner screens are in the Next.js portal at `/b2b`. Sign out between roles (top right).

### A. Partner onboarding & KYC
1. Open `http://localhost:3000/b2b/register` and fill the 3 steps. Validation runs per field (email/phone/website format, country dropdown, password 8–72 chars with a letter and a digit + confirm password); *Continue* is blocked until the step is valid. Step 3: optionally attach KYC files (≤ 10 MB each), tick the declaration, submit. You land on `/b2b` with a *Pending KYC* banner.
2. In the admin app, sign in as **superadmin** → **B2B → Partners**. The new agency (and `Everest New Agency`) is in the queue.
3. Open it → **Verify** its document → **Approve & Activate**.
4. Sign back in as that agency: the dashboard now shows the wallet, and the **Catalog / Seat holds / Bookings / Wallet / Users / Roles / Requests / Developer** tabs appear.
5. Try **Reject** (reason required) and **Suspend** on a partner, then confirm its user gets clear `403`s.

### B. Pricing, holds & instant booking (portal, as `admin@himalaya-travels.example`)
1. **Catalog → Demo Package.** The contract card shows NET $700. Pick `demo-dep-capped` (the first departure), 2 travellers, markup `100`, **Calculate quote**:
   net **$1,400**, client sees **$1,500**, source *contract*, availability *4 (your allotment)*.
2. **Hold 2 seats** — a live countdown starts (30 min). **Release seat hold** frees them; **Seat holds** lists history.
3. Hold again → **Checkout** → fill 2 travellers → pick **Wallet** → **Confirm & pay**. You get a `BA-<number>` reference (numbers start at 1444).
4. **Bookings → open it:** pricing breakdown, invoice, travellers. **Wallet** now shows **$8,600** and the ledger has a *Booking* row.

### C. Cancellation & amendment
1. On the booking: **Cancel booking** → refund goes back to the wallet. Penalty depends on days to departure
   (30+ days 0 %, 15–29 days 25 %, 7–14 days 50 %, under 7 days 100 %). The departures here are 40+ days out, so refunds are in full.
2. Make another booking, then **Request amendment** (change pax or traveller details). Status becomes *Amendment requested*.
3. Staff: **B2B → Bookings → Amendments → Review → Approve amendment**. The price difference is charged/refunded automatically.

### D. On-request booking & approval
1. As the agency, on checkout tick **Submit as on-request**, or choose a departure with too few seats (`demo-dep-small`, 4+ pax). Status: *Pending approval*, nothing charged.
2. Staff: **B2B → Bookings → Needs approval → Approve** (or **Reject** with a reason). Wallet is debited on approval; rejecting releases any held seats.
3. A **SLA ticket** was opened automatically: partner sees it under **Requests**, staff under **SLA tickets**.

### E. Wallet top-up
- **Pay by transfer (no gateway needed):** as `finance@himalaya-travels.example` (or an agency admin) → **Wallet → Top up wallet**.
  Pick the method, enter the reference (UTR / control number) and the amount, attach a receipt (PDF/JPG/PNG/WebP, ≤ 10 MB) → **Submit for verification**.
  It appears under *Submitted payments* as **Awaiting verification**; the wallet does **not** change yet.
  Then staff (Vite admin) → **B2B → Payment receipts** → **Review** → check the receipt, set *Amount received*
  (less than submitted = part received) → **Approve and credit wallet** — or **Reject** with a reason the agent will see.
  Approval posts one immutable `WALLET_TOPUP` ledger entry keyed on the proof, so it can only credit once.
  The same method + reference can't be submitted twice (a rejected one can be resubmitted). Max 10 proofs waiting per agency.
  Set `B2B_PAYMENT_INSTRUCTIONS` (bank details etc.) to show them on the submit form.
- **Real gateway:** Wallet → **Top up wallet** needs PACO configured (otherwise it says *"PACO payment gateway is not configured"* — expected).
- **Also without a gateway:** staff open the agency → **Wallet → Adjust wallet** (immutable ledger entry), or simulate a confirmed payment:
  insert a payment row for the partner, then `PATCH /api/payments/:id/status {"status":"SUCCESS"}` as staff (credits once, however often you repeat it — see §5).

### F. Settlements & statement
- Agency admin / finance: **Settlements** → pick a date range → summary cards, *Reconciled* badge, **Export CSV**.
- Staff: **B2B → Settlements** → **Statement** (any agency; also the agency's *Statement* tab). Commission payouts and adjustments: agency → **Wallet → Adjust wallet** (the same reference can only be posted once).

### G. Developer portal (agency admin only)
1. **Developer → Create key** — copy the key from the one-time dialog (it can never be shown again).
2. `curl -H "x-api-key: b2b_live_…" http://localhost:5000/api/v1/b2b/packages` → works; revoke the key → `401`.
3. **Add endpoint** (see §6 for a local receiver), tick events, **Send test**, then watch the **delivery log**.

### H. SLA queue (staff)
**B2B Partners → Bookings & approvals → SLA tickets** lists tickets with time left / overdue. Open one to add internal notes, change priority/due date, **Escalate now**, **Start work** or **Resolve**.
Approving, rejecting or cancelling the linked booking resolves its ticket automatically. To see escalation without waiting, run:
```sql
update b2b_sla_tickets set "dueAt" = now() - interval '1 minute', "createdAt" = now() - interval '2 hours' where status = 'OPEN';
```
The per-minute sweep moves it to **Escalated**, and later **Breached** once overdue by half its window (min. 1 h).

### I. Booking status and payment
1. Portal → **Catalog → package → Checkout**: the booking is paid in full from the wallet and is **Confirmed** at once. On-request bookings wait in **Pending approval** and are charged to the wallet when staff approve them.
2. Booking status and payment status are separate. Statuses: Pending approval → (Changes requested) → Confirmed → (Amendment requested) → Completed, or Cancelled. Payment: Unpaid / Partly paid / Paid / (Partly) refunded.
3. A booking is marked **Completed** after its trip ends. Staff can run that sweep now: `POST /api/admin/b2b/bookings/sweep` (the scheduler runs it every 10 minutes).
4. Cancelling a part-paid booking applies the normal cancellation schedule; the refund (including money that came by transfer) goes back to the **wallet**.

### J. Pilgrim details & documents
- Booking → **Travellers**: *Edit details* (DOB, passport/ID no., expiry, emergency contact, dietary) and *Upload* (passport front/back, photo, ID proof, medical certificate). Details can be completed after booking, up to departure.
- Rules: a passport must be valid **6 months after the trip ends** (blocked); Kailash-type trips need passport front + back + photo and warn at age 70+; Indian nationals can use an ID proof on other trips. "Strict" trips are those whose title contains a word from `B2B_STRICT_PACKAGE_KEYWORDS` (default `kailash`).
- **Clients** (sidebar) lists pilgrims already booked (IDs masked); on checkout use *Fill from saved client*.
- Staff see the same checklist on the booking's page; **Departures** shows *travellers ready* per departure and downloads the manifest CSV.

### K. Documents
Booking → **Documents** (opens a print page — use *Print / save as PDF*): **Confirmation** (client-facing, agent letterhead, client price only), **Invoice** (company → agency, net price + payments + balance), **Travel voucher** (only once paid in full), and a **receipt** per payment.

### L. Staff reports
- **B2B → Overview**: receipts and bookings waiting, collected, owed, top agencies, seats on the next departures.
- **Bookings → Export CSV**, **Departures → Manifest**, agency → **Statement → Download CSV**, **Audit log → Export CSV**.

### M. Password reset (staff-issued — agencies cannot reset their own)
Agency users have **no self-service "forgot password"**. They ask their agency admin or our team; **staff** open **B2B → Partners → the agency → Users → Reset password**, copy the one-time link (valid 24 hours, shown once; also emailed if SMTP is set; a new link voids any earlier one) and pass it on. The user opens it (`B2B_PORTAL_URL/b2b/reset-password?token=…`), chooses a password, and signs in. Every password field in the portal has a show/hide eye.
(Creating an agency from the admin panel uses the same link mechanism, valid 3 days.)

### N. Who sees which bookings
- Bookings belong to the agency: **every user of an agency sees all of that agency's bookings** (list, detail, dashboard dues, saved clients). There is no per-user booking visibility setting. Another agency's booking is a 404.
- Roles still decide what a user can *do* (e.g. only admin/finance pay; only admin/booking agent book).

### O. Staff create an agency · request changes · staff filters
- **B2B → Partners → Create agency** (permission `create:b2b_partner`; the Super Admin has it after `npm run seed`): the agency starts **Active** (no KYC wait); its first admin gets a **one-time setup link** (3 days) shown once in the dialog and emailed if SMTP is set. No one ever sees a password.
- **Request changes** (open the booking → *Request changes*): the booking becomes **Changes requested**, the agency sees your note, edits pilgrim details, and clicks **Resubmit for approval** (back to *Pending approval* with a new response clock). You can't approve while it waits; you can still reject it, and the agency can cancel it. Tab **Waiting on agency** lists them.
- **Bookings → All bookings** filters: agency, package, payment status, created from/to (plus status, search). A booking's page has **Print**.

## 4. Same flow with curl

```bash
API=http://localhost:5000/api
login() { curl -s $API/auth/login -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$2\"}" | jq -r .data.accessToken; }
H() { echo "Authorization: Bearer $1"; }
A=$(login admin@himalaya-travels.example 'Demo@1234')
STAFF=$(login superadmin@example.local 'SuperAdmin@1234')

# wallet, catalog, quote
curl -s $API/b2b/wallet/summary -H "$(H $A)" | jq .data
curl -s $API/b2b/packages -H "$(H $A)" | jq '.data.items[0].rate'
curl -s $API/b2b/pricing/quote -H "$(H $A)" -H 'Content-Type: application/json' \
  -d '{"packageId":"demo-b2b-package","departureId":"demo-dep-capped","paxCount":2,"agentMarkup":100}' | jq .data

# hold, then confirm it as a booking
HOLD=$(curl -s $API/b2b/inventory/holds -H "$(H $A)" -H 'Content-Type: application/json' \
  -d '{"departureId":"demo-dep-capped","seatsHeld":2}' | jq -r .data.id)
curl -s $API/b2b/bookings/instant -H "$(H $A)" -H 'Content-Type: application/json' -d "{
  \"holdId\":\"$HOLD\",\"fundingMethod\":\"WALLET\",\"agentMarkup\":100,
  \"travellers\":[{\"fullName\":\"Guest One\",\"email\":\"g1@example.com\",\"nationality\":\"Nepali\",\"countryCode\":\"977\",\"isLead\":true},
                 {\"fullName\":\"Guest Two\",\"email\":\"g2@example.com\",\"nationality\":\"Nepali\",\"countryCode\":\"977\"}]}" | jq '.data|{reference,b2bStatus,netPayable,ledger}'

# staff: pending queue, approve, ledger adjustment, settlement
curl -s "$API/admin/b2b/bookings?status=PENDING_APPROVAL" -H "$(H $STAFF)" | jq '.data.items[].reference'
# curl -s -X POST $API/admin/b2b/bookings/<id>/approve -H "$(H $STAFF)" -H 'Content-Type: application/json' -d '{}'
curl -s -X POST $API/admin/b2b/partners/<partnerId>/settlements -H "$(H $STAFF)" -H 'Content-Type: application/json' \
  -d '{"kind":"COMMISSION_CREDIT","amount":500,"description":"November commission","settlementRef":"bank-001"}'   # same ref twice posts once
```

Endpoint map: partner `/api/b2b/*`, staff `/api/admin/b2b/*`, API-key `/api/v1/b2b/*` (read + quote only).

## 5. Things worth checking on purpose

| Test | Expected |
|---|---|
| Book more seats than available on `demo-dep-small` | `409`, nothing changes |
| Fire 10 parallel 1-seat holds on a 3-seat departure | exactly 3 succeed, the rest `409` |
| Book with a wallet too small | `402`, no seats taken, no ledger row |
| Cancel the same booking twice | second call `409`, one refund only |
| Confirm the same top-up payment 5× | wallet credited once |
| Agency A reads agency B's booking/hold/key by id | `404` |
| Agency user calls `/api/admin/b2b/*` | `403` |
| Pending-KYC agency opens wallet/team/catalog | `403` "pending KYC approval" |
| Suspended agency | operational routes `403`, `GET /api/b2b/partner/me` still works |
| API key past 60 req/min (or its own limit) | `429` + `Retry-After` |
| Edit/delete a ledger row in SQL | rejected by the database (append-only trigger) |

## 6. Testing webhooks locally

Webhook URLs must be `https://` in production. For local testing start the API with:

```bash
B2B_WEBHOOK_ALLOW_PRIVATE=true npm run dev        # dev only — never in production
```

and run a tiny receiver that verifies the signature (`sha256=HMAC(secret, timestamp + "." + body)`):

```js
// receiver.mjs — node receiver.mjs <whsec_secret_from_the_one-time_dialog>
import http from 'http'; import { createHmac, timingSafeEqual } from 'crypto';
const secret = process.argv[2];
http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)).on('end', () => {
    const ts = req.headers['x-b2b-timestamp'];
    const expect = 'sha256=' + createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
    const got = String(req.headers['x-b2b-signature']);
    const ok = got.length === expect.length && timingSafeEqual(Buffer.from(got), Buffer.from(expect));
    console.log(req.headers['x-b2b-event'], ok ? 'VALID' : 'BAD SIGNATURE', body);
    res.statusCode = ok ? 200 : 401; res.end();
  });
}).listen(9000);
```

Add endpoint `http://localhost:9000/`, **Send test**, then make/cancel a booking. Return a non-2xx from the receiver to watch retries
(30 s, 60 s, 2 min, … up to 5 attempts, then *failed*); `B2B_WEBHOOK_BACKOFF_BASE_MS=1000` makes that quick for testing.

## 7. Useful environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` | required |
| `B2B_SECRET_ENCRYPTION_KEY` | encrypts webhook secrets at rest (falls back to `JWT_SECRET`) — set it in production |
| `B2B_WEBHOOK_ALLOW_PRIVATE=true` | allow `http://localhost` webhook targets — **dev only** |
| `B2B_WEBHOOK_BACKOFF_BASE_MS`, `B2B_WEBHOOK_TIMEOUT_MS` | speed up retries / shorten timeouts when testing |
| `B2B_STRICT_PACKAGE_KEYWORDS`, `B2B_AGE_WARNING` | which trips need passport back page + age check (default `kailash`, age 70) |
| `B2B_PORTAL_URL` | base URL used in password-reset emails |
| `NEXT_PUBLIC_COMPANY_NAME` / `_EMAIL` / `_PHONE` / `_ADDRESS` / `_EMERGENCY` | operator details printed on invoices, receipts and vouchers |
| `B2B_PAYMENT_INSTRUCTIONS` | text shown to agents on the *Top up wallet* form (bank account, UPI id, …) |
| `PACO_*` | real wallet top-ups (see `.env.example`); unset = top-up returns `503` |
| `SMTP_*`, `BOOKING_ADMIN_EMAIL` | credit-alert and SLA emails (skipped when unset) |

## 8. Reset everything

```bash
cd backend && npx prisma migrate reset --force   # wipes the DB, re-applies the baseline, runs prisma db seed
npm run seed:b2b-roles && npm run seed:b2b-demo
```

## 9. Troubleshooting

- **Partner login on the admin app shows "Partner accounts use the partner portal"** — expected; agencies sign in at `/b2b`. Staff accounts signing in at `/b2b/login` are refused and told to use the admin app.
- **Portal shows "Please sign in" repeatedly** — cookies are scoped to `/b2b`; check the Next app can reach the API (`API_URL`) and that the API is running.
- **"Partner account is not active"** — the agency is pending/suspended; approve it from **B2B → Partners**.
- **Admin sidebar looks short / Users & Roles missing** — intentional for now (`VISIBLE_LABELS` in `navConfig.ts`; set it to `null` to restore the full menu).
- **Public site `/` jumps to `/b2b`** — intentional temporary redirect in `frontend/next.config.ts`.
- **Catalog is empty** — run `npm run seed:b2b-demo`; the package must be active and have a future departure.
- **Wallet top-up says gateway not configured** — expected without PACO keys; use *Adjust wallet* as staff.
- **429 on registration** — the public register endpoint allows 10 attempts/hour per IP; restart the API in dev to clear it.
- **Webhook "private address" error** — the URL isn't public https; use `B2B_WEBHOOK_ALLOW_PRIVATE=true` locally.
