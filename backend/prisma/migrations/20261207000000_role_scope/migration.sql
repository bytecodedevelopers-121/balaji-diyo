-- CreateEnum
CREATE TYPE "RoleScope" AS ENUM ('STAFF', 'PARTNER');

-- AlterTable
ALTER TABLE "roles" ADD COLUMN "scope" "RoleScope" NOT NULL DEFAULT 'STAFF';

-- The legacy shared partner role is partner-scoped. Per-role rows and the
-- user backfill are done by prisma/seed-b2b-roles.ts (npm run seed:b2b-roles).
UPDATE "roles" SET "scope" = 'PARTNER' WHERE "name" = 'B2B Partner';

-- Agency-defined custom roles
ALTER TABLE "roles" ADD COLUMN "b2bPartnerId" TEXT;
CREATE INDEX "roles_b2bPartnerId_idx" ON "roles"("b2bPartnerId");
ALTER TABLE "roles" ADD CONSTRAINT "roles_b2bPartnerId_fkey" FOREIGN KEY ("b2bPartnerId") REFERENCES "b2b_partners"("id") ON DELETE SET NULL ON UPDATE CASCADE;
