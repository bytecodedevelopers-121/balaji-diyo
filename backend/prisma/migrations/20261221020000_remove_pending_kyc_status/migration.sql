-- Agencies are created by staff (already active), so the self-signup statuses are removed: PENDING_KYC and
-- REJECTED (which only an application could reach). Any agency still in either is moved to SUSPENDED, so
-- nobody gains access without a staff decision; activating one that was never verified still requires a
-- verified KYC document.

UPDATE "b2b_partners"
SET "rejectionReason" = COALESCE("rejectionReason", CASE "status"::text
      WHEN 'PENDING_KYC' THEN 'Awaiting KYC review'
      ELSE 'Application was rejected'
    END),
    "status" = 'SUSPENDED'
WHERE "status"::text IN ('PENDING_KYC', 'REJECTED');

-- AlterEnum (Postgres can't drop enum values: recreate the type)
ALTER TABLE "b2b_partners" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "B2BPartnerStatus" RENAME TO "B2BPartnerStatus_old";
CREATE TYPE "B2BPartnerStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
ALTER TABLE "b2b_partners" ALTER COLUMN "status" TYPE "B2BPartnerStatus" USING ("status"::text::"B2BPartnerStatus");
ALTER TABLE "b2b_partners" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
DROP TYPE "B2BPartnerStatus_old";
