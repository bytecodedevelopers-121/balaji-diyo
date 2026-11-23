-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "b2bCreatedById" TEXT;

-- AlterTable
ALTER TABLE "custom_bookings" ADD COLUMN     "b2bCreatedById" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "b2bSeeAllBookings" BOOLEAN;
