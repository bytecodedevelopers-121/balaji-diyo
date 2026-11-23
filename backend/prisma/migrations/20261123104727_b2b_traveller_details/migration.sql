-- CreateEnum
CREATE TYPE "B2BTravellerDocType" AS ENUM ('PASSPORT_FRONT', 'PASSPORT_BACK', 'PHOTO', 'ID_PROOF', 'MEDICAL_CERT', 'OTHER');

-- AlterTable
ALTER TABLE "travellers" ADD COLUMN     "dietary" VARCHAR(60),
ADD COLUMN     "emergencyContact" VARCHAR(200),
ADD COLUMN     "idType" VARCHAR(20),
ADD COLUMN     "passportExpiry" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "b2b_traveller_documents" (
    "id" TEXT NOT NULL,
    "travellerId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "docType" "B2BTravellerDocType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "b2b_traveller_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "b2b_traveller_documents_bookingId_idx" ON "b2b_traveller_documents"("bookingId");

-- CreateIndex
CREATE INDEX "b2b_traveller_documents_travellerId_docType_idx" ON "b2b_traveller_documents"("travellerId", "docType");

-- AddForeignKey
ALTER TABLE "b2b_traveller_documents" ADD CONSTRAINT "b2b_traveller_documents_travellerId_fkey" FOREIGN KEY ("travellerId") REFERENCES "travellers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
