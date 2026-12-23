-- B2B bookings are now priced and settled in the agency's own currency (NPR, INR or USD) instead of always USD,
-- so each booking records the currency of its amounts. Existing B2B bookings take their agency's currency
-- (until now only USD agencies could book, so in practice they all become USD).
ALTER TABLE "bookings" ADD COLUMN "currency" VARCHAR(3);

UPDATE "bookings" b
SET "currency" = p."currency"
FROM "b2b_partners" p
WHERE b."b2bPartnerId" = p."id" AND b."channel" = 'B2B' AND b."currency" IS NULL;
