-- Bookings belong to the agency: every user of an agency sees all of its bookings.
ALTER TABLE "users" DROP COLUMN IF EXISTS "b2bSeeAllBookings";
