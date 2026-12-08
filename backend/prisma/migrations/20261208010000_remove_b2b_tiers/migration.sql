-- Partner tiers are removed: booking rules are now global defaults in code (B2B_RULES) and prices come from
-- the agent's own contract or the package's all-agents price. This drops the tier link and the tier table.

-- DropForeignKey
ALTER TABLE "b2b_partners" DROP CONSTRAINT "b2b_partners_tierId_fkey";

-- DropIndex
DROP INDEX "b2b_partners_status_tierId_idx";

-- AlterTable
ALTER TABLE "b2b_partners" DROP COLUMN "tierId";

-- DropTable
DROP TABLE "b2b_partner_tiers";

-- CreateIndex
CREATE INDEX "b2b_partners_status_idx" ON "b2b_partners"("status");

-- The tier permissions no longer guard anything (role links are removed by ON DELETE CASCADE).
DELETE FROM "permissions" WHERE subject = 'b2b_tier';
