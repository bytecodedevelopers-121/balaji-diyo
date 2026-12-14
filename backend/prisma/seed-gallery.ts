// prisma/seed-gallery.ts
//
// Imports the website's built-in gallery photos (prisma/seed-data/gallery-photos.json)
// into the admin as Gallery Albums: one album per photo category, linked to a
// destination category. Each photo is downloaded into uploads/public/gallery-seed
// and stored as a Media row. The first photo is the album cover (FEATURED) and the
// every photo, the cover included, is one of its photos (GALLERY). The photographer credit is kept on each photo.
//
// Safe to re-run: an album whose slug already exists is skipped, nothing is deleted.
//
//   npm run seed:gallery
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PrismaClient, AttachmentRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { revalidateFrontendTags } from '../src/lib/revalidate-frontend';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const DATA_DIR = path.join(__dirname, 'seed-data');
const LOCAL_PHOTOS = path.join(DATA_DIR, 'gallery-photos');
const UPLOADS_PUBLIC = path.join(__dirname, '..', 'uploads', 'public');
const FOLDER = 'gallery-seed';
const OWNER_TYPE = 'gallery-album';

interface PhotoJson { id: string; url: string; caption: string; by: string; license: string; page: string }
interface CategoryJson { key: string; label: string; photos: PhotoJson[] }

/** Destination category each album belongs to, by title. Created when missing. */
const DESTINATION_TITLE: Record<string, string> = {
  kailash: 'Tibet · Kailash',
  kathmandu: 'Kathmandu · Bhaktapur · Patan',
  pokhara: 'Pokhara',
  mustang: 'Mustang',
  terai: 'Terai',
  chitwan: 'Chitwan',
  trekking: 'Trekking',
  expedition: 'Expedition',
};

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'gallery-seed/1.0 (Node.js)' } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt >= 4 || (res.status !== 429 && res.status < 500)) throw new Error(`HTTP ${res.status}`);
    await wait(2000 * attempt);
  }
}

/** Reads the photo (local file or download), saves it under uploads/public and returns its Media id. */
async function ensureMedia(photo: PhotoJson): Promise<string | null> {
  const fileName = `${photo.id}.jpg`;
  const storagePath = `${FOLDER}/${fileName}`;
  const target = path.join(UPLOADS_PUBLIC, storagePath);

  if (!fs.existsSync(target)) {
    let bytes: Buffer;
    try {
      bytes = photo.url.startsWith('/')
        ? fs.readFileSync(path.join(LOCAL_PHOTOS, path.basename(photo.url)))
        : await download(photo.url);
    } catch (error) {
      console.warn(`  ! skipped ${photo.id}: ${(error as Error).message}`);
      return null;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    await wait(300); // be gentle with Wikimedia
  }

  const existing = await prisma.media.findFirst({ where: { fullPath: storagePath, deletedAt: null } });
  if (existing) return existing.id;

  const { width, height } = await sharp(target).metadata();
  const media = await prisma.media.create({
    data: {
      fullName: fileName,
      fullPath: storagePath,
      extension: 'jpg',
      mime: 'image/jpeg',
      altText: photo.caption,
      caption: photo.caption,
      width: width ?? null,
      height: height ?? null,
    },
  });
  return media.id;
}

async function ensureDestination(title: string): Promise<string> {
  const type = await prisma.categoryType.findUnique({ where: { key: 'destination' } });
  if (!type) throw new Error('Category type "destination" is missing: run the main seed first.');
  const found = await prisma.category.findFirst({ where: { title, typeId: type.id } });
  if (found) return found.id;
  const created = await prisma.category.create({ data: { title, typeId: type.id } });
  console.log(`  + destination "${title}"`);
  return created.id;
}

function credit(photo: PhotoJson): string | null {
  if (photo.url.startsWith('/')) return null;
  return `Photo: ${photo.by} · ${photo.license} · ${photo.page}`;
}

async function main() {
  const categories = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'gallery-photos.json'), 'utf8')) as CategoryJson[];

  for (const [order, category] of categories.entries()) {
    const slug = slugify(category.label);
    const taken = await prisma.urlInfo.findFirst({ where: { ownerType: OWNER_TYPE, urlSlug: slug } });
    if (taken) {
      console.log(`= ${category.label}: already imported, skipped`);
      continue;
    }

    console.log(`${category.label}: ${category.photos.length} photos`);
    const destinationId = await ensureDestination(DESTINATION_TITLE[category.key] ?? category.label);

    const mediaIds: { mediaId: string; photo: PhotoJson }[] = [];
    for (const photo of category.photos) {
      const mediaId = await ensureMedia(photo);
      if (mediaId) mediaIds.push({ mediaId, photo });
    }
    if (mediaIds.length === 0) {
      console.warn(`  ! no photos saved, album not created`);
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const album = await tx.galleryAlbum.create({
        data: { title: category.label, displayOrder: order, isFeatured: order < 3, destinationId },
      });
      await tx.urlInfo.create({ data: { ownerType: OWNER_TYPE, ownerId: album.id, urlSlug: slug, urlTitle: category.label } });
      const cover = mediaIds[0];
      await tx.attachment.createMany({
        data: [
          { mediaId: cover.mediaId, ownerType: OWNER_TYPE, ownerId: album.id, role: AttachmentRole.FEATURED, sortOrder: 0, shortDescription: credit(cover.photo) },
          ...mediaIds.map(({ mediaId, photo }, i) => ({
            mediaId,
            ownerType: OWNER_TYPE,
            ownerId: album.id,
            role: AttachmentRole.GALLERY,
            sortOrder: i,
            shortDescription: credit(photo),
          })),
        ],
      });
    });
    console.log(`  ✓ album "${category.label}" (${mediaIds.length} photos)`);
  }

  // Let the website's Gallery page show the albums now, not after its cache expires.
  await revalidateFrontendTags(['gallery-albums', 'gallery'], ['/gallery']);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
