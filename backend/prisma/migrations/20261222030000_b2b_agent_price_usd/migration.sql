-- Agency package prices are now set once, in USD. NPR / INR agencies are charged the live NRB conversion,
-- and the rate used is recorded on each booking. The per-currency NPR / INR price rows are removed.

-- Refuse to drop an NPR / INR price that has no USD price beside it: it would silently lose that agency's price.
-- Set the USD price for those agency/package pairs first, then re-run.
DO $$
DECLARE orphans INT;
BEGIN
  SELECT COUNT(*) INTO orphans FROM (
    SELECT "partnerId", "packageId" FROM "b2b_partner_package_prices"
    GROUP BY 1, 2 HAVING NOT bool_or("currency" = 'USD')
  ) t;
  IF orphans > 0 THEN
    RAISE EXCEPTION '% agency/package price(s) exist only in NPR/INR. Add their USD price before migrating.', orphans;
  END IF;
END $$;

DELETE FROM "b2b_partner_package_prices" WHERE "currency" <> 'USD';

DROP INDEX IF EXISTS "b2b_partner_package_prices_partnerId_packageId_currency_key";
ALTER TABLE "b2b_partner_package_prices" DROP COLUMN "currency";
ALTER TABLE "b2b_partner_package_prices" RENAME COLUMN "price" TO "priceUsd";
CREATE UNIQUE INDEX "b2b_partner_package_prices_partnerId_packageId_key" ON "b2b_partner_package_prices"("partnerId", "packageId");

DROP TYPE "B2BPriceCurrency";

ALTER TABLE "bookings" ADD COLUMN "exchangeRate" DECIMAL(12,4);
