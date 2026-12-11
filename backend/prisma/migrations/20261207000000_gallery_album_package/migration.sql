-- Gallery albums can optionally belong to a package (trip).
ALTER TABLE "gallery_albums" ADD COLUMN "packageId" TEXT;

CREATE INDEX "gallery_albums_packageId_idx" ON "gallery_albums"("packageId");

ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
