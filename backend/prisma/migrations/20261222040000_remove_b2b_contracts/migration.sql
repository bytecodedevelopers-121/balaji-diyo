-- Partner contracts are removed. Agency pricing is the per-agency USD price (b2b_partner_package_prices)
-- or the package's all-agents price; booking rules (cut-off, status) come from the departure.

-- Keep what agencies pay today: a contract's NET price applied only to USD agencies with no own price.
-- Carry the most relevant active NET contract (valid today, else the one valid latest) into an agency
-- USD price for exactly those agency/package pairs.
INSERT INTO "b2b_partner_package_prices" ("id", "partnerId", "packageId", "priceUsd", "createdAt", "updatedAt")
SELECT DISTINCT ON (c."partnerId", c."packageId")
  'mig_' || md5(c."id"), c."partnerId", c."packageId", c."netUnitPrice", NOW(), NOW()
FROM "b2b_partner_contracts" c
JOIN "b2b_partners" p ON p."id" = c."partnerId"
WHERE c."isActive"
  AND c."rateType" = 'NET'
  AND c."netUnitPrice" > 0
  AND p."currency" = 'USD'
  AND NOT EXISTS (
    SELECT 1 FROM "b2b_partner_package_prices" pp
    WHERE pp."partnerId" = c."partnerId" AND pp."packageId" = c."packageId"
  )
ORDER BY c."partnerId", c."packageId",
  (CURRENT_DATE BETWEEN c."validFrom"::date AND c."validTo"::date) DESC,
  c."validTo" DESC;

DROP TABLE "b2b_partner_contracts";
DROP TYPE "B2BRateType";
