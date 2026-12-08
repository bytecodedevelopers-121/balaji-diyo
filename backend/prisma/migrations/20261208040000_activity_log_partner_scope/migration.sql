ALTER TABLE "activity_logs" ADD COLUMN "partnerId" TEXT, ADD COLUMN "ipAddress" TEXT;

-- Backfill: B2B entries record the agency in actionCategoryId.
UPDATE "activity_logs" SET "partnerId" = "actionCategoryId"
WHERE "actionCategory" LIKE 'b2b\_%' AND "actionCategoryId" IS NOT NULL;

-- Partner-user actions without a category id fall back to the actor's agency.
UPDATE "activity_logs" l SET "partnerId" = u."b2bPartnerId"
FROM "users" u
WHERE l."partnerId" IS NULL AND l."loggerType" = 'user' AND u."id" = l."loggerId" AND u."b2bPartnerId" IS NOT NULL;

CREATE INDEX "activity_logs_partnerId_createdAt_idx" ON "activity_logs"("partnerId", "createdAt");
