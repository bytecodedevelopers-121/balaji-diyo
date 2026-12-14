-- CreateEnum
CREATE TYPE "B2BPriceCurrency" AS ENUM ('NPR', 'INR', 'USD');

-- CreateTable
CREATE TABLE "b2b_partner_package_prices" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "currency" "B2BPriceCurrency" NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "b2b_partner_package_prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "b2b_partner_package_prices_partnerId_idx" ON "b2b_partner_package_prices"("partnerId");

-- CreateIndex
CREATE UNIQUE INDEX "b2b_partner_package_prices_partnerId_packageId_currency_key" ON "b2b_partner_package_prices"("partnerId", "packageId", "currency");

-- AddForeignKey
ALTER TABLE "b2b_partner_package_prices" ADD CONSTRAINT "b2b_partner_package_prices_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "b2b_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "b2b_partner_package_prices" ADD CONSTRAINT "b2b_partner_package_prices_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
