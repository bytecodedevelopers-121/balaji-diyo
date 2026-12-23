-- Departures are date-only (midnight UTC), so a 24h cut-off closed booking at the start of the day
-- before departure. Default to 0h so agents can book through the day before; move rows still on the
-- old default along with it. Departures given any other cut-off keep it.
ALTER TABLE "package_departures" ALTER COLUMN "cutoffHours" SET DEFAULT 0;
UPDATE "package_departures" SET "cutoffHours" = 0 WHERE "cutoffHours" = 24;
