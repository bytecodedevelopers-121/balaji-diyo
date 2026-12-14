-- CreateTable
CREATE TABLE "b2b_partner_contacts" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "designation" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(40),
    "email" VARCHAR(254),
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "b2b_partner_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "b2b_partner_contacts_partnerId_idx" ON "b2b_partner_contacts"("partnerId");

-- AddForeignKey
ALTER TABLE "b2b_partner_contacts" ADD CONSTRAINT "b2b_partner_contacts_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "b2b_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
