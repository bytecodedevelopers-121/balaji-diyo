-- Removes booking statuses that no flow produces any more (DRAFT, HELD, PENDING_PAYMENT, EXPIRED) and the
-- advance/balance schedule columns that only existed for PENDING_PAYMENT. Refuses to run if any row still uses a
-- removed status, so no booking is silently re-labelled.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "bookings" WHERE "b2bStatus"::text IN ('DRAFT', 'HELD', 'PENDING_PAYMENT', 'EXPIRED'))
     OR EXISTS (SELECT 1 FROM "custom_bookings" WHERE "b2bStatus"::text IN ('DRAFT', 'HELD', 'PENDING_PAYMENT', 'EXPIRED')) THEN
    RAISE EXCEPTION 'Bookings still use DRAFT, HELD, PENDING_PAYMENT or EXPIRED. Resolve them (cancel or confirm) before running this migration.';
  END IF;
END $$;

ALTER TYPE "B2BBookingStatus" RENAME TO "B2BBookingStatus_old";
CREATE TYPE "B2BBookingStatus" AS ENUM ('PENDING_APPROVAL', 'CHANGES_REQUESTED', 'CONFIRMED', 'AMENDMENT_REQUESTED', 'CANCELLED', 'COMPLETED');
ALTER TABLE "bookings" ALTER COLUMN "b2bStatus" TYPE "B2BBookingStatus" USING ("b2bStatus"::text::"B2BBookingStatus");
ALTER TABLE "custom_bookings" ALTER COLUMN "b2bStatus" TYPE "B2BBookingStatus" USING ("b2bStatus"::text::"B2BBookingStatus");
DROP TYPE "B2BBookingStatus_old";

ALTER TABLE "bookings" DROP COLUMN "advanceRequired", DROP COLUMN "advanceDueAt", DROP COLUMN "balanceDueAt", DROP COLUMN "lastReminderDays";
