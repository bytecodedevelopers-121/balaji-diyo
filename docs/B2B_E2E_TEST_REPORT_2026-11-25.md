# B2B Partner Portal: End-to-End Test Report

**Date:** 25 Nov 2026 · **Run ID:** `mwvp3rpe` · **Measured against:** `B2B_Travel_Booking_Partner_Management.docx`

## Result

**The B2B system meets the requirements document, apart from the out-of-scope payment gateways.** 79 checks ran across 9 phases, and all 79 pass.
- 77 passed automatically.
- 2 (8.1 and 10.1) were marked failed by my text matching. I checked both against their screenshots, and the features work.
  
I found **1 bug outside B2B** (the admin dashboard analytics call returns a 500) and **3 small gaps**. They are listed under [Findings](#findings).

## How it was tested

- **What ran:** the real apps on this machine, against your local database:
  - API (`backend`, :5000)
  - Partner portal (`frontend`, :3000/b2b)
  - Admin app (`frontend-admin`, :5173)
  - Public site
- **How the screens were driven:** a headless Chromium browser (Playwright) clicked through the screens like a user: forms, uploads, dialogs, downloads.
- **No demo data was used.** Everything was created through the UI:
  - staff users
  - packages, departures and seat capacity
  - agencies (one self-registered, one created by staff, one rejected)
  - team members, contracts, bookings and transfer receipts
- **Who acted:** each person used their own browser session: Super Admin, B2B Finance staff, B2B Operations staff, two agency admins, a booking agent and an agency finance manager.
- **Time-based rules** (overdue, automatic release, trip completed): **a throwaway copy of the database** was used, with dates moved forward. A second API instance ran against it, and the staff "sweep" was triggered through the API, not the UI. The copy was deleted afterwards. **Your database's dates were never edited.**
- **Emails:** SMTP is not configured locally, so no emails were sent. Setup links were read from the screen.

## Results by requirement section

| Doc § | Area | Checks | Result |
|---|---|---|---|
| 2 | Roles and access control | 9 | ✅ Pass |
| 3 | Public website | 5 | ✅ Pass |
| 4.1 | Partner registration and approval | 12 | ✅ Pass |
| 4.2 | Partner dashboard | covered in §5–7 | ✅ Pass |
| 5 | Partner-specific pricing | 8 | ✅ Pass |
| 6 | Bookings and passengers | 16 | ✅ Pass |
| 7 | Payment collection and tracking (manual transfer) | 11 | ✅ Pass |
| 8 | Payment example (scaled) | 3 | ✅ Pass |
| 9 | Booking and payment statuses | 4 | ✅ Pass |
| 10 | Admin dashboard and reports | 5 | ✅ Pass |
| 7.1 | Online gateways (eSewa / Khalti / Fonepay / UPI) | — | Out of scope (no plan yet) |

### §2 Roles and access control
- **B2B Finance staff** can open Payment verification, Bookings and Settlements. They are blocked from Allotments, SLA, Tiers and Users.
- **B2B Operations staff** can open Bookings, Allotments and SLA. They are blocked from Payment verification, Settlements, Tiers and Users.
- **Pending-KYC agency:** the menu shows only *Dashboard*, and the catalog URL says *"Your agency account is pending KYC approval"*.
- **Booking agent:** no Team, Settlements or Developer menu items. Cannot see bookings the agency admin made (**BA-1452** was hidden).
- **Agency finance manager:** sees Wallet, Settlements and all of the agency's bookings.
- **Agency admin:** sees every agency booking, including the agent's **BA-1445**.
- **Cross-agency access:** Agency B opening Agency A's booking URL gets *"Booking not found"* and no data.
- **Public visitors:** see only the public price; no partner price appears on public pages.

### §3 Public website
- The new packages appear at `/trip/<slug>` with the public price ($450 and $2,200).
- A contact-form inquiry submitted by a visitor appeared in admin **Inquiries**.
- The partner application is the register wizard at `/b2b/register`.
- **Phone (390 px) and tablet (820 px):** the public package page and the portal have no sideways scrolling, and the portal uses a menu-button drawer.
- I did not check the homepage or the dedicated Muktinath / Kailash destination pages. Those are CMS content, not B2B features.

### §4.1 Registration and approval
1. **Agency A self-registers** in 3 steps with a KYC PDF and sees *"Application under review"*.
2. **Staff approve it:** verify the document, choose Silver, click **Approve & Activate**. The full menu appears for the agency.
3. **Staff create Agency B** (Gold, $5,000 credit). A one-time setup link is shown; the agency admin sets a password and signs in. **Reusing the link is refused** (*"invalid or has expired"*).
4. **Agency C is rejected** with a reason, and the agency sees the reason.
5. **Agency B is suspended:** it sees *"Your agency account is suspended"* and the catalog is blocked. Reactivating restores access.
6. **Profile:** shows business name, contact person, address, phone, email and registration number.

### §5 Partner-specific pricing
| Who | Package | Price shown to agency |
|---|---|---|
| Public | Muktinath | $450 |
| Agency A (Silver, 10% commission) | Muktinath | **$405** |
| Agency B (Gold, 12.5% commission) | Muktinath | **$393.75** |
| Agency B, after a staff NET contract | Kailash | **$1,800**, then **$1,750** after staff edited it |
| Agency A | Kailash | $1,980 (unaffected by B's contract) |

- Contract create and edit are recorded in the Activity log.
- Agency A never sees Agency B's contract.

### §6 Bookings and passengers
| Ref | Scenario | Outcome |
|---|---|---|
| BA-1445 | Individual booking, pay by transfer | *Awaiting advance*, advance $121.50 |
| BA-1446 | Group of 4 to Kailash with lead contact | *Awaiting advance*, $7,920 |
| — | Passport upload; passport expiring within 6 months of trip end | Upload OK. Expiry refused: *"Passport must be valid for 6 months after the trip ends"* |
| BA-1447 | On-request → staff **Request changes** → agency **Resubmit** → staff **Approve** | Note shown to agency; ends *Awaiting advance* |
| BA-1448 | On-request → staff **Reject** with reason | *Cancelled*, reason shown |
| BA-1449 | 4 pax on a 3-seat departure | Forced to **Submit request**, *Pending approval* |
| BA-1450 | Instant booking on credit → **amendment** 2→3 pax → staff approve | Net $787.50 → $1,181.25, new pilgrim listed |
| BA-1451 | Cancel a confirmed booking | *Cancelled*, refunded $393.75 (40+ days out = 0% penalty) |
| — | Staff **View** of the booking record | Reference, agency, package, date, pilgrims, price, payment summary and status all present |
| — | Departure manifest CSV | Downloads with pilgrims, passport, emergency-contact columns |

### §7 and §8 Payments (manual transfer), using the document's example scaled to a $7,920 booking
| Step | Agency action | Staff action | Paid | Remaining |
|---|---|---|---|---|
| 1 | Transfer #1 $2,640 + voucher | Approve | $2,640 | $5,280 → booking **Confirmed** |
| 2 | Transfer $2,112 | **Reject** with reason (shown to agency) | $2,640 | $5,280 |
| 3 | Corrected transfer $2,112 | Approve | $4,752 | $3,168 |
| 4 | Re-submit the same reference | — | *refused: "already been submitted"* | — |
| 5 | Final $3,168 | Approve | $7,920 | $0, **travel voucher appears** |

- All 3 payments are listed with amount, date, method, reference and status. The confirmation, invoice, voucher and each receipt (RCT-1006/7/8) print.
- **Wallet:** a $500 transfer top-up was approved → wallet $500. BA-1445 was then paid from the wallet in two parts ($100, then $305) → *Paid*.
- **Credit line:**
  - Using credit past 80% shows *"Credit limit almost reached: 93.63%"*.
  - A booking over the limit is refused (*"Insufficient available credit"*).
  - Staff recorded a $3,000 repayment: credit used went from $4,831.25 to $1,831.25.
- **Traceability:** the verifying staff user is stored on each receipt and in the Activity log (*Payment proof approved*).

### §9 Booking and payment statuses
- **Separate statuses** are shown side by side: **BA-1454** shows *Confirmed* + *Partly paid*.
- **Time-based checks**, run on the throwaway copy:
  - **Overdue:** balance date in the past → BA-1454 is flagged overdue and listed under *Overdue*.
  - **Automatic release:** advance deadline passed with no receipt → BA-1452 became *Expired* (*"The advance payment was not received in time"*) and the seat was returned (booked 8 → 7).
  - **Completed:** trip end date in the past → BA-1450 became *Completed*.
  - **Reminder:** a balance reminder was triggered (`reminded: 1`).
- **Refunded:** cancellation sets the payment status to *Refunded*.

### §10 Reports
- **Overview** shows collected, receivable, overdue, awaiting verification, agencies, bookings, awaiting advance and top agencies.
- **All-bookings filters:** agency, package, **departure** (new), payment status and created dates each narrowed the list correctly.
- **CSV exports:** bookings CSV (11 rows), departures and manifests, and the agency settlement statement CSV.

### UI fixes made earlier in this session
- **Mouse-wheel scroll** works on portal pages (600 px) and on form pages (260 px).
- **Forms open as pages:** forms that were popups now open as pages, aligned with the sidebar.

## Findings

| # | Severity | What | Where |
|---|---|---|---|
| 1 | **Bug** (not B2B) | When the Google Analytics call fails, the API's error handler itself crashes: `err.code?.startsWith is not a function`. Google errors carry a numeric `code`, so the admin dashboard gets a 500 instead of a clean error. **Fixed:** the handler now checks `typeof err.code === "string"` before `.startsWith`. The analytics call itself still fails locally, because the GA4 service-account key in `backend/.env` can't be decoded (`DECODER routines::unsupported`). | [error.middleware.ts:40](../backend/src/common/middleware/error.middleware.ts#L40) |
| 2 | Minor | The **B2B Finance** and **B2B Operations** roles land on the admin Dashboard. It calls the analytics endpoint they have no permission for, so it gets a 403. Either hide those widgets for these roles or land them on a B2B page. | admin Dashboard |
| 3 | Minor | The payment-verification dialog doesn't show **who** verified a receipt. It is recorded (receipt row and Activity log), just not shown there. | B2BPaymentProofsPage |
| 4 | Minor | Registration has no separate "contact person" field. The first admin's name serves as the contact. | RegisterWizard |

## Not covered
- **Online gateways:** eSewa / Khalti / Fonepay / UPI and the PACO card top-up (out of scope).
- **Content pages:** homepage and destination landing pages (CMS content).
- **Not in the document:** seat holds with countdown, the developer portal and webhooks, and the SLA queue screens.
- **Email delivery:** SMTP is not configured.

## Test data left in your local database
Everything uses run ID `mwvp3rpe` or the names below. Delete it or keep it as sample data.
- **Staff users:** `e2e-finance-mwvp3rpe@example.com`, `e2e-ops-mwvp3rpe@example.com` (password `Staff@12345`).
- **Packages:** *Muktinath Darshan Tour*, *Kailash Mansarovar Yatra*, each with 3 departures. **Categories:** *Nepal*, *Tibet*.
- **Agencies:**
  - *Annapurna Pilgrimage Treks* (Silver), with admin, agent and finance users
  - *Himalayan Yatra Services* (Gold, plus its NET contract)
  - *Quick Holidays Nepal* (rejected)
  - Agency password: `Agency@2026`.
- **Bookings:** BA-1445 to BA-1454, plus their receipts, ledger entries and uploaded PDFs.
- **One stray contract:** an inactive contract on your own *Kailash Yatra* package. My script picked that package by mistake; I deactivated the contract right away.
- **Restore point:** a full backup taken before the run is at `/tmp/claude-1000/-home-mingtindu-Bytecode-joyful-trekking/a7210970-8900-4ec2-85ac-52a8e35a6266/scratchpad/app-before-e2e.dump`. Restore with `pg_restore --clean -d app <file>`. **It is in a temporary folder; copy it somewhere permanent if you want to keep it.**
