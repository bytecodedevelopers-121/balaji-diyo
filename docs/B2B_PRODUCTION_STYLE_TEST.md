# B2B Production-Style Test Run

Test every flow in the requirements document the way it would happen in production: real people, real data entered through the screens.
No demo seed, no SQL edits, no curl shortcuts.

It runs on your normal local database and dev servers. For setup, see [B2B_TESTING_GUIDE.md](B2B_TESTING_GUIDE.md) §1. The requirement-by-requirement checklist is [B2B_REQUIREMENTS_TEST_PLAN.md](B2B_REQUIREMENTS_TEST_PLAN.md). Use it to tick results as you go.

## Ground rules

1. **Only system configuration is seeded.** That means permissions, the Super Admin, the staff roles (`npx prisma db seed`) and the four partner tiers with the "B2B Partner" role (`npm run seed:b2b-tiers`). Production gets exactly these too. **Do not run `seed:b2b-demo`.**
2. **Ignore the demo records already in your database:** the agencies coded `DEMO-…`, the `@…example` users and "Demo Package — 5 Day Himalayan Journey". Don't sign in as them or book them.
3. **Use email addresses you can open** (Gmail `+` aliases work: `you+agency1@gmail.com`). To receive the setup links, password-reset links and alerts, fill in `SMTP_*` in `backend/.env`. Without SMTP they are only shown on screen, which still works.
4. **One browser profile per person** (or a normal window plus an incognito window), so staff and agency sessions don't log each other out.
5. **Anything that only happens after time passes** (overdue balance, automatic release, trip completed) is in Phase 9. Check it on later days instead of changing dates in the database.

## Cast

| Person | Where | Created in |
|---|---|---|
| Super Admin | Admin app | Already exists (`superadmin@example.local`) |
| Finance staff (role **B2B Finance**) | Admin app | Phase 1 |
| Operations staff (role **B2B Operations**) | Admin app | Phase 1 |
| Agency A admin: self-registers | Partner portal | Phase 3 |
| Agency A booking agent and finance manager | Partner portal | Phase 4 |
| Agency B admin: created by staff | Partner portal | Phase 3 |
| Public visitor | Public site | Not signed in |

---

## Phase 1: Staff setup (Super Admin)

- [ ] Change the Super Admin password (**Profile**).
- [ ] **Users → Create**: the finance user with role **B2B Finance** and the operations user with role **B2B Operations**. Sign in as each once and confirm they only see their B2B screens (requirements §2).
- [ ] **B2B Partners → Tiers**: review Bronze/Silver/Gold/Strategic. Set the commission, credit limit, hold time and advance policy you actually want (§5).

## Phase 2: Products (Super Admin or Operations)

Create the real trips. The document centres on **Muktinath Darshan** and **Kailash Yatra**.

- [ ] **Packages → Create** "Muktinath Darshan": itinerary, duration, inclusions, exclusions, photos, **public price**. Mark it active (§3).
- [ ] **Packages → Create** "Kailash Yatra …". Keep "Kailash" in the title: that switches on the strict passport and age rules (§6).
- [ ] On each package → **Departures**, add these dates:
  - **one about 10 days away.** It is inside the balance window, so the whole price is due as advance and the trip completes soon.
  - **one about 60 days away**, for advance plus balance payments.
  - **one small departure** (e.g. 3 seats), for the sold-out case.
- [ ] **B2B Partners → Departures**: set seat capacity on those departures.
- [ ] Public site: open both packages signed out. You should see the public price, itinerary and dates, and **no partner price** (§3, §2).

## Phase 3: Agencies come on board (§4.1)

**Agency A registers itself**
- [ ] Public site → **Partner with us** → register at `/b2b/register`: business name, contact person, address, phone, email, registration number and a real KYC document (PDF or photo).
- [ ] As Agency A: you can sign in but only see the *Pending KYC* dashboard.
- [ ] Super Admin → **Partners & KYC** → open Agency A → view the document → **Verify** → tier **Silver** → **Approve & Activate**.
- [ ] Agency A reloads: Catalog, Bookings, Wallet and the other sections appear.

**Agency B is created by staff**
- [ ] Super Admin → **Create agency**: tier **Gold**, a credit limit, and an admin email you control.
- [ ] Open the one-time setup link (on screen or by email), set the password and sign in.

**Lifecycle**
- [ ] Register a third agency with a fake document → staff **Reject** with a reason → that agency sees the rejection.
- [ ] **Suspend** Agency B → its users are blocked → **Reactivate**.

## Phase 4: Agency A builds its team (§2)

- [ ] Agency A admin → **Team → Invite**: a booking agent and a finance manager (real emails).
- [ ] Booking agent: can book, but can't see Team, Settlements or other people's bookings.
- [ ] Finance manager: can see all bookings and Wallet, and can pay, but can't book.

## Phase 5: Partner pricing (§5)

- [ ] Agency A (Silver) and Agency B (Gold) each open the same package. Each sees their own tier price, and both differ from the public price.
- [ ] Super Admin → **Contracts**: give Agency B a special NET price on Kailash, valid from today. Agency B's quote changes; Agency A's does not.
- [ ] Edit that contract price, then check Agency B sees the new figure.
- [ ] **Activity log** shows who changed the contract and when.

## Phase 6: Bookings (§6)

All of these are done by **Agency A's booking agent** unless stated.

- [ ] **Individual booking**: Muktinath, 60-day departure, 1 pilgrim, **Pay by transfer**. The booking shows *Awaiting advance* and the advance due.
- [ ] **Group booking**: Kailash, 60-day departure, 4 pilgrims with lead contact details.
  - [ ] Upload passports and photos for each (**Travellers → Upload**).
  - [ ] Enter one passport that expires within 6 months of the trip end. It should be refused.
- [ ] **On-request booking**: tick *Submit as on-request* (or ask for more seats than the small departure has). It shows *Pending approval*.
  - [ ] Operations staff → **Request changes** with a note → the agent edits the details and **Resubmits** → Operations **Approves**.
- [ ] Another on-request booking → Operations **Rejects** with a reason → the agent sees it as cancelled, with the reason.
- [ ] Confirmed booking → **Request amendment** (add a pilgrim) → Operations approves → the price difference shows.
- [ ] **Cancel** one booking → the refund follows the cancellation schedule.
- [ ] Agency B tries to open one of Agency A's bookings by URL → not found.

## Phase 7: Payments by bank transfer (§7, §8, §9)

Reproduce the document's example on the Kailash group booking, using real transfer references, or made-up but unique ones.

- [ ] Agency A's finance manager → booking → **I paid by transfer**: first payment, a reference and a screenshot of the voucher.
- [ ] The booking still shows the old balance with *Awaiting verification*.
- [ ] Finance staff → **Payment verification** → open the receipt → **Approve**. Paid and remaining amounts update, the booking is *Confirmed* (once the advance is covered) and payment is *Partly paid*.
- [ ] Second payment → Finance staff **Reject** it with a reason → the agency sees the reason and the balance is unchanged. Resubmit correctly → approve.
- [ ] Submit the same reference again → refused as a duplicate.
- [ ] Pay the rest → payment is *Paid* and the travel voucher appears.
- [ ] Booking → **Documents**: print the confirmation, invoice, a receipt for each payment, and the voucher (§4.2).
- [ ] The activity log shows which finance user verified each payment (§7.3).
- [ ] **Agency B**: book with the **credit line** until the limit warning shows, then pay it back by transfer (Wallet → **I paid by transfer**) and let Finance approve it.

## Phase 8: Reports (§10), signed in as Super Admin and Finance staff

- [ ] **Overview**: partner counts, bookings, collected, receivable, awaiting verification and departure fill, all matching what you did above.
- [ ] **Bookings → All**: filter by agency, package, **departure**, payment status and date range. Each filter matches your bookings.
- [ ] **Export CSV** and **Departures & manifests → Manifest CSV**: open them and check the pilgrims and amounts.
- [ ] **Settlements**: reconcile Agency B and record its repayment.

## Phase 9: Things that need time to pass

Check these over the following days, without editing the database:

- [ ] **Day 2**: a pay-by-transfer booking whose advance was never paid has been **released automatically** (seats returned).
- [ ] **Balance date passed** on a part-paid booking → it shows **Overdue** and appears in the staff **Overdue** tab.
- [ ] **After the 10-day departure** → its confirmed bookings show **Completed**.
- [ ] Reminder emails arrived (if SMTP is set).

---

## Not tested (out of scope for now)

Online gateways (eSewa, Khalti, Fonepay, UPI) and PACO card top-ups. Record those methods as bank transfers.

## When something fails

Note the phase and step, who was signed in, what you clicked, and what you saw (a screenshot helps). Send it to the developer as is.
