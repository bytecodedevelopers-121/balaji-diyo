// prisma/seed-design.ts
//
// Loads the content of the website design template (index.html) into the
// database: the Tours / Trekking / Expedition categories, the packages with
// itinerary, prices, departures, included/excluded lists, add-ons and photos,
// plus the blog posts and FAQs. Data comes from prisma/seed-data/design.json.
//
// Prices and dates are the template's placeholders: review them in the admin
// before taking bookings. No reviews are created.
//
// Safe to re-run: a package or blog whose slug already exists, and an FAQ whose
// question already exists, are left untouched. Nothing is updated or deleted.
// Photos hosted on Wikimedia Commons are downloaded (needs internet).
//
//   npm run seed:design
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { AddOnChargeBy, AttachmentRole, CostDetailType, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const FRONTEND_PUBLIC = path.join(__dirname, '..', '..', 'frontend', 'public');
const UPLOADS_PUBLIC = path.join(__dirname, '..', 'uploads', 'public');

type CategoryKey = 'tour' | 'trekking' | 'expedition';

interface Design {
  packages: {
    id: string;
    title: string;
    cat: CategoryKey;
    region: string;
    days: number;
    diff: string;
    price: number;
    alt?: string | null;
    season?: string | null;
    sum: string;
    hl: string[];
    it: { t: string; d: string }[];
    inc: string[];
    exc: string[];
    image: string;
    gallery: { url: string; caption: string }[];
    dates: string[];
  }[];
  categories: Record<CategoryKey, { n: string; d: string }>;
  blogs: { id: string; img: string; t: string; d: string; cat: string; ex: string; body: string[] }[];
  faqs: [string, string][];
  addons: { id: string; n: string; d: string; p: number; mode: 'flat' | 'pax' }[];
}

const design: Design = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-data', 'design.json'), 'utf8'));

/** Same slug fallbacks as the website's listing pages (frontend/src/design/catalog.shared.ts). */
const CATEGORY_SLUGS: Record<CategoryKey, string[]> = {
  tour: ['tour', 'nepal-tour-packages'],
  trekking: ['trekking', 'trekking-routes-in-nepal'],
  expedition: ['expedition', 'nepal-peak-climbing'],
};

const FEATURED = new Set([
  'kailash-mansarovar-helicopter-2027',
  'muktinath-yatra',
  'everest-base-camp-trek',
  'annapurna-base-camp-trek',
  'pokhara-lakeside-escape',
  'island-peak-expedition',
]);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

// ── Taxonomy ────────────────────────────────────────────────────────────────
async function categoryType(key: string, name: string) {
  return (await prisma.categoryType.upsert({ where: { key }, update: {}, create: { key, name } })).id;
}

async function category(typeKey: string, typeName: string, title: string, description?: string) {
  const typeId = await categoryType(typeKey, typeName);
  const found = await prisma.category.findFirst({ where: { typeId, title, deletedAt: null } });
  return (found ?? (await prisma.category.create({ data: { title, typeId, description } }))).id;
}

/** The listing category: an existing one with either slug is reused, so current packages stay listed. */
async function listingCategory(key: CategoryKey) {
  for (const slug of CATEGORY_SLUGS[key]) {
    const url = await prisma.urlInfo.findUnique({ where: { ownerType_urlSlug: { ownerType: 'category', urlSlug: slug } } });
    if (url) return url.ownerId;
  }
  const { n, d } = design.categories[key];
  const id = await category('destination', 'Destination', n, d);
  const own = await prisma.urlInfo.findUnique({ where: { ownerType_ownerId: { ownerType: 'category', ownerId: id } } });
  if (!own) {
    await prisma.urlInfo.create({ data: { ownerType: 'category', ownerId: id, urlSlug: CATEGORY_SLUGS[key][0], urlTitle: n } });
  }
  return id;
}

// ── Media ───────────────────────────────────────────────────────────────────
interface Credit {
  by: string;
  license: string;
}

/** Author and licence of the Wikimedia photos, read from the website's photo list. */
function photoCredits(): Map<string, Credit> {
  const credits = new Map<string, Credit>();
  const file = path.join(__dirname, '..', '..', 'frontend', 'src', 'design', 'photos.ts');
  if (!fs.existsSync(file)) return credits;
  const source = fs.readFileSync(file, 'utf8');
  const photos = JSON.parse(source.slice(source.indexOf('= {') + 2, source.lastIndexOf('}') + 1)) as Record<
    string,
    Credit & { src: string; full: string }
  >;
  for (const p of Object.values(photos)) {
    if (!p.by) continue;
    credits.set(p.src, p);
    credits.set(p.full, p);
  }
  return credits;
}
const CREDITS = photoCredits();

/** Copies a template image (or downloads a remote one) into uploads and returns its media id. */
async function ensureMedia(source: string, caption: string): Promise<string | null> {
  const remote = source.startsWith('https://');
  const fileName = remote ? decodeURIComponent(source.split('/').pop()!).replace(/[^\w.-]+/g, '-') : path.basename(source);
  const storagePath = `seed/${fileName}`;
  const target = path.join(UPLOADS_PUBLIC, storagePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });

  if (!fs.existsSync(target)) {
    if (remote) {
      try {
        const response = await fetch(source, { headers: { 'User-Agent': 'seed-script/1.0' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        console.warn(`  ! photo not downloaded, skipped: ${source} (${(error as Error).message})`);
        return null;
      }
    } else {
      const local = path.join(FRONTEND_PUBLIC, source);
      if (!fs.existsSync(local)) {
        console.warn(`  ! image not found, skipped: ${source}`);
        return null;
      }
      fs.copyFileSync(local, target);
    }
  }

  const existing = await prisma.media.findFirst({ where: { fullPath: storagePath } });
  if (existing) return existing.id;
  const ext = path.extname(fileName).slice(1).toLowerCase();
  const credit = CREDITS.get(source);
  const media = await prisma.media.create({
    data: {
      fullName: fileName,
      fullPath: storagePath,
      extension: ext,
      mime: ext === 'png' ? 'image/png' : 'image/jpeg',
      altText: caption,
      caption: credit ? `${caption} (Photo: ${credit.by}, ${credit.license}, Wikimedia Commons)` : caption,
    },
  });
  return media.id;
}

async function attach(ownerType: 'package' | 'blog', ownerId: string, source: string, caption: string, sortOrder: number) {
  const mediaId = await ensureMedia(source, caption);
  if (!mediaId) return;
  const role = sortOrder === 0 ? AttachmentRole.FEATURED : AttachmentRole.GALLERY;
  await prisma.attachment.create({ data: { mediaId, ownerType, ownerId, role, sortOrder } });
}

// ── Packages ────────────────────────────────────────────────────────────────
async function costCategory(name: string, type: CostDetailType) {
  const found = await prisma.costCategory.findFirst({ where: { name, type, deletedAt: null } });
  return (found ?? (await prisma.costCategory.create({ data: { name, type, sortOrder: 0 } }))).id;
}

async function seedPackage(p: Design['packages'][number], index: number) {
  const existing = await prisma.urlInfo.findUnique({ where: { ownerType_urlSlug: { ownerType: 'package', urlSlug: p.id } } });
  if (existing) return false;

  const listingId = await listingCategory(p.cat);
  const destinationId = await category('destination', 'Destination', p.region);
  const gradeId = await category('trip_gradings', 'Trip Gradings', p.diff);

  const pkg = await prisma.package.create({
    data: {
      title: p.title,
      abstract: p.sum,
      details: `<p>${esc(p.sum)}</p>`,
      highlights: list(p.hl),
      price: p.price,
      duration: p.days,
      durationType: 'Days',
      maxAltitude: p.alt || null,
      isFeatured: FEATURED.has(p.id),
      sortOrder: index,
      destinationId,
      gradeId,
      categories: { connect: [...new Set([listingId, destinationId])].map((id) => ({ id })) },
      facts: { create: p.season ? [{ factTitle: 'Best Season', factValue: p.season }] : [] },
      priceGroups: { create: [{ packageTier: 'Standard', minPeople: 1, maxPeople: 20, unitPrice: p.price, isDefault: true }] },
      addOns: {
        create: design.addons.map((a) => ({
          addonTitle: a.n,
          addonDescription: a.d,
          addonPrice: a.p,
          addonUnit: a.mode === 'flat' ? 'per booking' : 'per person',
          chargeBy: a.mode === 'flat' ? AddOnChargeBy.FLAT : AddOnChargeBy.PERSON,
        })),
      },
      departures: {
        create: p.dates.map((d) => ({ departureDate: new Date(d), departureCost: p.price, departureStatus: 'available' })),
      },
    },
  });
  await prisma.urlInfo.create({ data: { ownerType: 'package', ownerId: pkg.id, urlSlug: p.id, urlTitle: p.title } });

  for (const [type, title, items] of [
    [CostDetailType.INCLUDE, 'Included', p.inc],
    [CostDetailType.EXCLUDE, 'Not included', p.exc],
  ] as const) {
    await prisma.costDetail.create({
      data: {
        packageId: pkg.id,
        costCategoryId: await costCategory(title, type),
        detailKey: title,
        detailTitle: title,
        detailDescription: list(items),
        detailType: type,
      },
    });
  }

  const itinerary = await prisma.itinerary.create({ data: { packageId: pkg.id, title: p.title } });
  await prisma.itineraryDetail.createMany({
    data: p.it.map((day, i) => ({
      itineraryId: itinerary.id,
      sortOrder: i,
      itineraryDay: String(i + 1),
      itineraryTitle: day.t,
      itineraryDescription: `<p>${esc(day.d)}</p>`,
    })),
  });

  // First photo is the card/hero image, the rest fill the gallery.
  const photos = [{ url: p.image, caption: p.title }, ...p.gallery.filter((g) => g.url !== p.image)];
  for (const [i, photo] of photos.entries()) await attach('package', pkg.id, photo.url, photo.caption, i);

  return true;
}

// ── Blogs and FAQs ──────────────────────────────────────────────────────────
async function seedBlogs() {
  const author = await prisma.blogAuthor.upsert({
    where: { email: 'info@example.com' },
    update: {},
    create: { name: 'Balaji Diyo Team', email: 'info@example.com' },
  });
  let created = 0;
  for (const post of design.blogs) {
    const existing = await prisma.urlInfo.findUnique({ where: { ownerType_urlSlug: { ownerType: 'blog', urlSlug: post.id } } });
    if (existing) continue;
    const categoryId = await category('blog', 'Blog', post.cat);
    const blog = await prisma.blog.create({
      data: {
        title: post.t,
        abstract: post.ex,
        content: post.body.map((b) => `<p>${esc(b)}</p>`).join(''),
        blogDate: new Date(post.d),
        authors: { connect: [{ id: author.id }] },
        categories: { connect: [{ id: categoryId }] },
      },
    });
    await prisma.urlInfo.create({ data: { ownerType: 'blog', ownerId: blog.id, urlSlug: post.id, urlTitle: post.t } });
    await attach('blog', blog.id, post.img, post.t, 0);
    created += 1;
  }
  console.log(`blogs: ${created} created, ${design.blogs.length - created} already present`);
}

async function seedFaqs() {
  let created = 0;
  for (const [i, [question, answer]] of design.faqs.entries()) {
    if (await prisma.fAQ.findFirst({ where: { question } })) continue;
    await prisma.fAQ.create({ data: { question, answer, faqOrder: i } });
    created += 1;
  }
  console.log(`faqs: ${created} created, ${design.faqs.length - created} already present`);
}

async function main() {
  let created = 0;
  for (const [index, p] of design.packages.entries()) {
    if (await seedPackage(p, index)) {
      created += 1;
      console.log(`  + ${p.id}`);
    }
  }
  console.log(`packages: ${created} created, ${design.packages.length - created} already present`);
  await seedBlogs();
  await seedFaqs();
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
