// prisma/seed-itinerary-routes.ts
//
// Fills each package's day-by-day start/end places, coordinates and altitudes
// from prisma/seed-data/itinerary-routes.json. The trip page draws its route
// map and altitude chart from these fields, and shows the places on each day.
//
// Only empty fields are filled: anything entered in the admin is kept, so it's
// safe to re-run. A package is matched by its web address (slug).
//
//   npm run seed:routes
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { revalidateFrontendTags } from '../src/lib/revalidate-frontend';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

interface RoutesJson {
  places: Record<string, [number, number, number]>;
  packages: Record<string, string[][]>;
}

const routes = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'seed-data', 'itinerary-routes.json'), 'utf8'),
) as RoutesJson;

const coordinate = (name: string) => `${routes.places[name][0]},${routes.places[name][1]}`;
const elevation = (name: string) => String(routes.places[name][2]);

async function main() {
  // Catch typos in the data file before touching the database.
  for (const [slug, days] of Object.entries(routes.packages)) {
    for (const stop of days.flat()) {
      if (!routes.places[stop]) throw new Error(`${slug}: unknown place "${stop}" (add it to "places")`);
    }
  }

  const touched: string[] = [];
  for (const [slug, days] of Object.entries(routes.packages)) {
    const url = await prisma.urlInfo.findFirst({ where: { ownerType: 'package', urlSlug: slug } });
    if (!url) {
      console.log(`- ${slug}: package not found, skipped`);
      continue;
    }
    const itinerary = await prisma.itinerary.findFirst({ where: { packageId: url.ownerId } });
    if (!itinerary) {
      console.log(`- ${slug}: no itinerary, skipped`);
      continue;
    }
    const details = await prisma.itineraryDetail.findMany({
      where: { itineraryId: itinerary.id },
      orderBy: { sortOrder: 'asc' },
    });

    let updated = 0;
    const seenDays = new Set<number>();
    for (const detail of details) {
      const day = Number(detail.itineraryDay);
      // Only the first row of each day: extra rows are side trips with their own stops.
      if (!Number.isInteger(day) || seenDays.has(day)) continue;
      seenDays.add(day);
      const stops = days[day - 1];
      if (!stops) continue;
      const from = stops[0];
      const to = stops[stops.length - 1];

      const data: Record<string, string> = {};
      if (!detail.origin) data.origin = from;
      if (!detail.destination) data.destination = to;
      if (!detail.originCoordinate) data.originCoordinate = coordinate(from);
      if (!detail.destinationCoordinate) data.destinationCoordinate = coordinate(to);
      if (!detail.originElevation) data.originElevation = elevation(from);
      if (!detail.destinationElevation) data.destinationElevation = elevation(to);
      if (Object.keys(data).length === 0) continue;

      await prisma.itineraryDetail.update({ where: { id: detail.id }, data });
      updated += 1;
    }
    console.log(`${updated ? '✓' : '='} ${slug}: ${updated} of ${seenDays.size} days filled`);
    if (updated) touched.push(slug);
  }

  // Refresh the changed trip pages now rather than when their cache expires.
  if (touched.length) {
    await revalidateFrontendTags(
      ['packages', 'trips', ...touched.map((slug) => `package:${slug}`)],
      touched.map((slug) => `/trip/${slug}`),
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
