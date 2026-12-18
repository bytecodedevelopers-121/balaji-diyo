-- Blog posts can be tagged with destination categories (shown on the post page).
-- CreateTable
CREATE TABLE "_BlogDestinations" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_BlogDestinations_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_BlogDestinations_B_index" ON "_BlogDestinations"("B");

-- AddForeignKey
ALTER TABLE "_BlogDestinations" ADD CONSTRAINT "_BlogDestinations_A_fkey" FOREIGN KEY ("A") REFERENCES "blogs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BlogDestinations" ADD CONSTRAINT "_BlogDestinations_B_fkey" FOREIGN KEY ("B") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
