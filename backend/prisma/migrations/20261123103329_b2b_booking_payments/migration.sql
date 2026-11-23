-- CreateEnum
CREATE TYPE "B2BPaymentStatus" AS ENUM ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "B2BPaymentDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "B2BBookingPaymentSource" AS ENUM ('WALLET', 'CREDIT', 'MANUAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "B2BBookingStatus" ADD VALUE 'PENDING_PAYMENT';
ALTER TYPE "B2BBookingStatus" ADD VALUE 'COMPLETED';

-- AlterTable
ALTER TABLE "b2b_partner_tiers" ADD COLUMN     "advancePct" DECIMAL(5,2) NOT NULL DEFAULT 30.0,
ADD COLUMN     "advanceWindowHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "balanceDueDays" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "b2b_payment_proofs" ADD COLUMN     "bookingId" TEXT;

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "advanceDueAt" TIMESTAMP(3),
ADD COLUMN     "advanceRequired" DECIMAL(12,2),
ADD COLUMN     "amountPaid" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "balanceDueAt" TIMESTAMP(3),
ADD COLUMN     "lastReminderDays" INTEGER,
ADD COLUMN     "paymentStatus" "B2BPaymentStatus";

-- CreateTable
CREATE TABLE "b2b_booking_payments" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "direction" "B2BPaymentDirection" NOT NULL,
    "source" "B2BBookingPaymentSource" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "proofId" TEXT,
    "ledgerEntryId" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "b2b_booking_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "b2b_booking_payments_receiptNo_key" ON "b2b_booking_payments"("receiptNo");

-- CreateIndex
CREATE INDEX "b2b_booking_payments_bookingId_createdAt_idx" ON "b2b_booking_payments"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "b2b_booking_payments_partnerId_createdAt_idx" ON "b2b_booking_payments"("partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "b2b_payment_proofs_bookingId_idx" ON "b2b_payment_proofs"("bookingId");

-- AddForeignKey
ALTER TABLE "b2b_payment_proofs" ADD CONSTRAINT "b2b_payment_proofs_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "b2b_booking_payments" ADD CONSTRAINT "b2b_booking_payments_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written integrity rules (Prisma cannot model these) ------------------------------------------

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_amount_paid_valid" CHECK (
    "amountPaid" >= 0 AND ("netPayable" IS NULL OR "amountPaid" <= "netPayable")
  ),
  ADD CONSTRAINT "bookings_advance_valid" CHECK (
    "advanceRequired" IS NULL OR ("advanceRequired" >= 0 AND "netPayable" IS NOT NULL AND "advanceRequired" <= "netPayable")
  );

ALTER TABLE "b2b_booking_payments"
  ADD CONSTRAINT "b2b_booking_payments_amount_positive" CHECK ("amount" > 0),
  -- A manual payment is always backed by a verified proof; wallet/credit payments by a ledger entry.
  ADD CONSTRAINT "b2b_booking_payments_source_backing" CHECK (
    ("source" = 'MANUAL' AND "proofId" IS NOT NULL) OR ("source" <> 'MANUAL' AND "direction" = 'OUT') OR ("source" <> 'MANUAL' AND "ledgerEntryId" IS NOT NULL)
  );

-- One booking payment per proof: a proof can never be applied to a booking twice.
CREATE UNIQUE INDEX "b2b_booking_payments_proof_key" ON "b2b_booking_payments" ("proofId") WHERE "proofId" IS NOT NULL;

-- Receipt numbers: RCT-<n>, gap-tolerant, allocated by the application.
CREATE SEQUENCE b2b_receipt_seq START 1001;

-- Immutable like the ledger: corrections are new rows (a refund is an OUT row), never edits.
CREATE FUNCTION b2b_booking_payments_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'b2b_booking_payments is append-only (% not allowed)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER b2b_booking_payments_no_update_delete
  BEFORE UPDATE OR DELETE ON "b2b_booking_payments"
  FOR EACH ROW EXECUTE FUNCTION b2b_booking_payments_immutable();

-- A proof that pays a booking is approved without a wallet ledger entry (the money never touches the wallet).
ALTER TABLE "b2b_payment_proofs" DROP CONSTRAINT "b2b_payment_proofs_decision_complete";
ALTER TABLE "b2b_payment_proofs" ADD CONSTRAINT "b2b_payment_proofs_decision_complete" CHECK (
  "status" = 'PENDING'
  OR ("reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL
      AND ("status" <> 'APPROVED' OR ("receivedAmount" IS NOT NULL AND ("ledgerEntryId" IS NOT NULL OR "bookingId" IS NOT NULL))))
);

-- Bookings that were already settled in full from the wallet/credit before payment tracking existed.
UPDATE "bookings"
   SET "amountPaid" = "netPayable", "paymentStatus" = 'PAID'
 WHERE "channel" = 'B2B' AND "netPayable" IS NOT NULL AND "b2bStatus" IN ('CONFIRMED', 'AMENDMENT_REQUESTED');
