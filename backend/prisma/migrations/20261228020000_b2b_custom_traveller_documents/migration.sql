-- Documents can belong to a traveller of a custom request too. "bookingId" then holds the custom booking's id.
ALTER TABLE "b2b_traveller_documents" ALTER COLUMN "travellerId" DROP NOT NULL, ADD COLUMN "customTravellerId" TEXT;
ALTER TABLE "b2b_traveller_documents" ADD CONSTRAINT "b2b_traveller_documents_customTravellerId_fkey" FOREIGN KEY ("customTravellerId") REFERENCES "custom_travellers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "b2b_traveller_documents_customTravellerId_docType_idx" ON "b2b_traveller_documents"("customTravellerId", "docType");
-- Exactly one owner.
ALTER TABLE "b2b_traveller_documents" ADD CONSTRAINT "b2b_traveller_documents_one_owner" CHECK (num_nonnulls("travellerId", "customTravellerId") = 1);
