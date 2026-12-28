-- The agency wallet, its ledger and refunds are removed. A booking is simply due until its transfer receipts are verified.
-- Destructive: wallet balances, the ledger, wallet top-ups and refund rows are deleted.

-- Booking payments: every row is money received, so direction / source / ledger link go. Payments once made from the
-- wallet stay as plain payments (their bookings remain paid).
ALTER TABLE "b2b_booking_payments" DISABLE TRIGGER b2b_booking_payments_no_update_delete;
DELETE FROM "b2b_booking_payments" WHERE "direction" = 'OUT';
ALTER TABLE "b2b_booking_payments" ENABLE TRIGGER b2b_booking_payments_no_update_delete;
ALTER TABLE "b2b_booking_payments" DROP CONSTRAINT "b2b_booking_payments_source_backing";
ALTER TABLE "b2b_booking_payments" DROP COLUMN "direction", DROP COLUMN "source", DROP COLUMN "ledgerEntryId";
DROP TYPE "B2BPaymentDirection";
DROP TYPE "B2BBookingPaymentSource";

-- Receipts always pay a booking. Receipts that topped up the wallet are deleted.
ALTER TABLE "b2b_payment_proofs" DROP CONSTRAINT "b2b_payment_proofs_decision_complete";
DELETE FROM "b2b_payment_proofs" WHERE "bookingId" IS NULL;
ALTER TABLE "b2b_payment_proofs" ALTER COLUMN "bookingId" SET NOT NULL, DROP COLUMN "ledgerEntryId";
ALTER TABLE "b2b_payment_proofs" ADD CONSTRAINT "b2b_payment_proofs_decision_complete" CHECK (
  "status" = 'PENDING'
  OR ("reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL AND ("status" <> 'APPROVED' OR "receivedAmount" IS NOT NULL))
);

-- Card top-ups.
DELETE FROM "payments" WHERE "b2bPartnerId" IS NOT NULL;
ALTER TABLE "payments" DROP COLUMN "b2bPartnerId";

-- Ledger and balance.
DROP TABLE "b2b_ledger_entries";
DROP FUNCTION b2b_ledger_entries_immutable();
DROP TYPE "LedgerEntryType";
DROP TYPE "LedgerDirection";
ALTER TABLE "b2b_partners" DROP COLUMN "walletBalance";

-- Without refunds, an amendment can lower the price below what was already paid.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_amount_paid_valid";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_amount_paid_valid" CHECK ("amountPaid" >= 0);

-- Payment status: the refund states go.
UPDATE "bookings" SET "paymentStatus" = CASE
    WHEN "amountPaid" <= 0 THEN 'UNPAID'::"B2BPaymentStatus"
    WHEN "amountPaid" >= COALESCE("netPayable", 0) THEN 'PAID'::"B2BPaymentStatus"
    ELSE 'PARTIALLY_PAID'::"B2BPaymentStatus" END
 WHERE "paymentStatus" IN ('PARTIALLY_REFUNDED', 'REFUNDED');
ALTER TYPE "B2BPaymentStatus" RENAME TO "B2BPaymentStatus_old";
CREATE TYPE "B2BPaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID');
ALTER TABLE "bookings" ALTER COLUMN "paymentStatus" TYPE "B2BPaymentStatus" USING ("paymentStatus"::text::"B2BPaymentStatus");
DROP TYPE "B2BPaymentStatus_old";

-- Funding method: transfer is the only one.
ALTER TABLE "custom_bookings" DROP COLUMN "fundingMethod";
UPDATE "bookings" SET "paymentOptions" = 'B2B_TRANSFER' WHERE "channel" = 'B2B' AND "paymentOptions" = 'B2B_WALLET';
UPDATE "invoices" SET "invoicePayType" = 'B2B_TRANSFER' WHERE "invoicePayType" = 'B2B_WALLET';
