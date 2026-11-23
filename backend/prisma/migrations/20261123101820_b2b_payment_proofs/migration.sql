-- CreateEnum
CREATE TYPE "B2BPaymentMethod" AS ENUM ('BANK_TRANSFER', 'UPI', 'IME_REMITTANCE', 'ESEWA', 'KHALTI', 'FONEPAY', 'OTHER');

-- CreateEnum
CREATE TYPE "B2BPaymentProofStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "b2b_payment_proofs" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "method" "B2BPaymentMethod" NOT NULL,
    "referenceNo" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "transferredAt" TIMESTAMP(3),
    "note" TEXT,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "status" "B2BPaymentProofStatus" NOT NULL DEFAULT 'PENDING',
    "receivedAmount" DECIMAL(12,2),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "ledgerEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "b2b_payment_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "b2b_payment_proofs_partnerId_createdAt_idx" ON "b2b_payment_proofs"("partnerId", "createdAt");

-- CreateIndex
CREATE INDEX "b2b_payment_proofs_status_createdAt_idx" ON "b2b_payment_proofs"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "b2b_payment_proofs" ADD CONSTRAINT "b2b_payment_proofs_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "b2b_partners"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written integrity rules (Prisma cannot model these) ------------------------------------------

-- The same transfer can't be claimed twice: one live (non-rejected) proof per method + reference,
-- across all partners. Case/whitespace-insensitive. A rejected proof frees its reference for a corrected resubmission.
CREATE UNIQUE INDEX "b2b_payment_proofs_live_reference_key"
  ON "b2b_payment_proofs" ("method", lower(btrim("referenceNo")))
  WHERE "status" <> 'REJECTED';

ALTER TABLE "b2b_payment_proofs"
  ADD CONSTRAINT "b2b_payment_proofs_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "b2b_payment_proofs_received_valid" CHECK ("receivedAmount" IS NULL OR ("receivedAmount" > 0 AND "receivedAmount" <= "amount")),
  -- An approved proof must record who/when/how much and the ledger entry it produced.
  ADD CONSTRAINT "b2b_payment_proofs_decision_complete" CHECK (
    "status" = 'PENDING'
    OR ("reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL
        AND ("status" <> 'APPROVED' OR ("receivedAmount" IS NOT NULL AND "ledgerEntryId" IS NOT NULL)))
  );
