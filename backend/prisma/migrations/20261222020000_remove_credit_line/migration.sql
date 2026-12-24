-- The credit line is removed: agencies pay from their prepaid wallet (or by bank transfer) only.
-- This drops the partner's credit limit / credit in use / alert columns, the ledger's second account
-- (every entry now moves the wallet), the CREDIT_LINE_DRAW / CREDIT_LINE_REPAYMENT entry types and the
-- CREDIT booking-payment source.
--
-- The ledger and booking payments are append-only, so credit history cannot be rewritten. The migration
-- refuses to run while any credit history or open credit exists: settle and reconcile those first.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "b2b_partners" WHERE "creditUsed" <> 0) THEN
    RAISE EXCEPTION 'Cannot remove the credit line: some agencies still have credit in use. Settle it first.';
  END IF;
  IF EXISTS (SELECT 1 FROM "b2b_ledger_entries" WHERE "account" = 'CREDIT' OR "entryType" IN ('CREDIT_LINE_DRAW', 'CREDIT_LINE_REPAYMENT')) THEN
    RAISE EXCEPTION 'Cannot remove the credit line: the ledger holds credit-line entries.';
  END IF;
  IF EXISTS (SELECT 1 FROM "b2b_booking_payments" WHERE "source" = 'CREDIT') THEN
    RAISE EXCEPTION 'Cannot remove the credit line: booking payments were made on credit.';
  END IF;
END $$;

-- Bookings that asked to be settled on credit (or wallet-then-credit) are settled from the wallet from now on.
UPDATE "bookings" SET "paymentOptions" = 'B2B_WALLET' WHERE "paymentOptions" IN ('B2B_CREDIT', 'B2B_SPLIT');
UPDATE "custom_bookings" SET "fundingMethod" = 'B2B_WALLET' WHERE "fundingMethod" IN ('B2B_CREDIT', 'B2B_SPLIT');

-- Partner: wallet balance only.
ALTER TABLE "b2b_partners" DROP CONSTRAINT "b2b_partners_balances_chk";
ALTER TABLE "b2b_partners" DROP COLUMN "creditLimit",
DROP COLUMN "creditUsed",
DROP COLUMN "creditAlertSentAt";
ALTER TABLE "b2b_partners" ADD CONSTRAINT "b2b_partners_balances_chk" CHECK ("walletBalance" >= 0);

-- Ledger: one account (the wallet). Every remaining entry type is keyed for idempotency.
DROP INDEX "b2b_ledger_idempotency_key";
ALTER TABLE "b2b_ledger_entries" DROP CONSTRAINT "b2b_ledger_amount_chk";
ALTER TABLE "b2b_ledger_entries" DROP COLUMN "account",
DROP COLUMN "creditUsedAfter";
ALTER TABLE "b2b_ledger_entries" ADD CONSTRAINT "b2b_ledger_amount_chk" CHECK ("amount" > 0 AND "balanceAfter" >= 0);
DROP TYPE "LedgerAccount";

ALTER TYPE "LedgerEntryType" RENAME TO "LedgerEntryType_old";
CREATE TYPE "LedgerEntryType" AS ENUM ('WALLET_TOPUP', 'BOOKING_DEBIT', 'REFUND_CREDIT', 'COMMISSION_CREDIT', 'ADJUSTMENT');
ALTER TABLE "b2b_ledger_entries" ALTER COLUMN "entryType" TYPE "LedgerEntryType" USING ("entryType"::text::"LedgerEntryType");
DROP TYPE "LedgerEntryType_old";

CREATE UNIQUE INDEX "b2b_ledger_idempotency_key"
  ON "b2b_ledger_entries" ("entryType", "referenceType", "referenceId")
  WHERE "referenceId" IS NOT NULL;

-- Booking payments: wallet or verified transfer receipt.
ALTER TABLE "b2b_booking_payments" DROP CONSTRAINT "b2b_booking_payments_source_backing";
ALTER TYPE "B2BBookingPaymentSource" RENAME TO "B2BBookingPaymentSource_old";
CREATE TYPE "B2BBookingPaymentSource" AS ENUM ('WALLET', 'MANUAL');
ALTER TABLE "b2b_booking_payments" ALTER COLUMN "source" TYPE "B2BBookingPaymentSource" USING ("source"::text::"B2BBookingPaymentSource");
DROP TYPE "B2BBookingPaymentSource_old";
ALTER TABLE "b2b_booking_payments"
  ADD CONSTRAINT "b2b_booking_payments_source_backing" CHECK (
    ("source" = 'MANUAL' AND "proofId" IS NOT NULL) OR ("source" <> 'MANUAL' AND "direction" = 'OUT') OR ("source" <> 'MANUAL' AND "ledgerEntryId" IS NOT NULL)
  );
