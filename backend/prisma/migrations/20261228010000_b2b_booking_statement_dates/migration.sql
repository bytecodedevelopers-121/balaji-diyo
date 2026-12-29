-- When a B2B booking became due and when it was cancelled: the dates its account statement lines carry.
ALTER TABLE "bookings" ADD COLUMN "confirmedAt" TIMESTAMP(3), ADD COLUMN "cancelledAt" TIMESTAMP(3);

-- Existing bookings: the audit log has the exact time; the invoice (issued on approval) or first payment is the next best.
WITH approved AS (
  SELECT "actionCategoryId" AS id, MIN("createdAt") AS at FROM "activity_logs" WHERE "actionKey" IN ('booking.approved', 'booking.instant_confirmed') GROUP BY 1
)
UPDATE "bookings" b SET "confirmedAt" = COALESCE(
    (SELECT a.at FROM approved a WHERE a.id = b."id"),
    (SELECT i."createdAt" FROM "invoices" i WHERE i."bookingId" = b."id"),
    (SELECT MIN(p."createdAt") FROM "b2b_booking_payments" p WHERE p."bookingId" = b."id"),
    CASE WHEN b."b2bStatus" <> 'CANCELLED' THEN b."createdAt" END)
 WHERE b."channel" = 'B2B' AND b."b2bStatus" IN ('CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED', 'CANCELLED');

WITH cancelled AS (
  SELECT "actionCategoryId" AS id, MAX("createdAt") AS at FROM "activity_logs" WHERE "actionKey" IN ('booking.cancelled', 'booking.rejected', 'booking.expired_unpaid') GROUP BY 1
)
UPDATE "bookings" b SET "cancelledAt" = COALESCE((SELECT c.at FROM cancelled c WHERE c.id = b."id"), b."updatedAt")
 WHERE b."channel" = 'B2B' AND b."b2bStatus" = 'CANCELLED';
