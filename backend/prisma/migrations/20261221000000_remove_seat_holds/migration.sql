-- Seat holds are removed. A booking now records the seats it occupies itself (seatsTaken + seatAllotmentId)
-- instead of through CONVERTED hold rows, and on-request bookings no longer reserve seats while they wait
-- for approval: seats are taken when the booking is approved. With nothing left to hold seats, the
-- heldSeats counters go too.

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "seatsTaken" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "seatAllotmentId" TEXT;

-- Carry over the seats each booking still occupies (CONVERTED holds not yet given back).
UPDATE "bookings" b
SET "seatsTaken" = h.seats, "seatAllotmentId" = h."allotmentId"
FROM (
  SELECT "convertedBookingId", SUM("seatsHeld")::int AS seats, MAX("allotmentId") AS "allotmentId"
  FROM "b2b_inventory_holds"
  WHERE "status" = 'CONVERTED' AND "releasedAt" IS NULL AND "convertedBookingId" IS NOT NULL
  GROUP BY "convertedBookingId"
) h
WHERE b."id" = h."convertedBookingId";

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_seats_taken_nonneg_chk" CHECK ("seatsTaken" >= 0);

-- Seat-invariant CHECKs referenced heldSeats: recreate them without it.
ALTER TABLE "package_departures" DROP CONSTRAINT "package_departures_seats_nonneg_chk",
DROP CONSTRAINT "package_departures_capacity_chk";
ALTER TABLE "b2b_inventory_allotments" DROP CONSTRAINT "b2b_allotments_seats_chk";

-- AlterTable
ALTER TABLE "package_departures" DROP COLUMN "heldSeats";
ALTER TABLE "b2b_inventory_allotments" DROP COLUMN "heldSeats";

ALTER TABLE "package_departures"
  ADD CONSTRAINT "package_departures_seats_nonneg_chk" CHECK ("bookedSeats" >= 0 AND "cutoffHours" >= 0),
  ADD CONSTRAINT "package_departures_capacity_chk" CHECK ("totalSeats" IS NULL OR ("totalSeats" >= 0 AND "bookedSeats" <= "totalSeats"));
ALTER TABLE "b2b_inventory_allotments"
  ADD CONSTRAINT "b2b_allotments_seats_chk" CHECK ("allocatedSeats" >= 0 AND "bookedSeats" >= 0 AND "allocatedSeats" >= "bookedSeats" AND "releaseBeforeHours" >= 0);

-- DropTable (its indexes, CHECKs and foreign keys go with it)
DROP TABLE "b2b_inventory_holds";
