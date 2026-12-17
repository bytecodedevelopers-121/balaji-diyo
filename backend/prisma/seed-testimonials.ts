// prisma/seed-testimonials.ts
//
// Seeds four SAMPLE testimonials so the Testimonials page and the homepage "Client Reviews" have
// something to show while the site is being built. They are placeholders, not real guest reviews:
// replace or delete them in Admin → Testimonials before launch.
//
// Safe to re-run: a row is looked up by name + title and created only if missing; nothing is deleted.
//
//   npm run seed:testimonials
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const SAMPLE_REVIEWS = [
  {
    fullName: 'Sarah',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    reviewDate: '2026-10-18',
    reviewRating: 5,
    reviewTitle: 'Well organised from start to finish',
    review:
      'Everything was arranged smoothly, from the airport pick-up to the hotels and the daily plan. Our guide was friendly, patient and knew the route very well.',
    isFeatured: true,
  },
  {
    fullName: 'Daniel',
    countryCode: 'US',
    countryName: 'United States',
    reviewDate: '2026-09-27',
    reviewRating: 5,
    reviewTitle: 'A trip we will remember for years',
    review:
      'The itinerary was well paced and the team answered every question before we travelled. We felt looked after the whole way and would happily book again.',
    isFeatured: true,
  },
  {
    fullName: 'Priya',
    countryCode: 'IN',
    countryName: 'India',
    reviewDate: '2026-08-09',
    reviewRating: 4.5,
    reviewTitle: 'Peaceful and meaningful pilgrimage',
    review:
      'The arrangements made it easy for our family to focus on the journey. Transport was comfortable and the accommodation was clean and welcoming.',
    isFeatured: true,
  },
  {
    fullName: 'Lukas',
    countryCode: 'DE',
    countryName: 'Germany',
    reviewDate: '2026-06-21',
    reviewRating: 5,
    reviewTitle: 'Great value and friendly people',
    review:
      'Good communication before and during the trip, fair pricing and a knowledgeable guide. Highly recommended for anyone visiting Nepal for the first time.',
    isFeatured: true,
  },
];

async function main() {
  let created = 0;
  for (const r of SAMPLE_REVIEWS) {
    const existing = await prisma.testimonial.findFirst({ where: { fullName: r.fullName, reviewTitle: r.reviewTitle } });
    if (existing) continue;
    await prisma.testimonial.create({ data: { ...r, reviewDate: new Date(r.reviewDate), isActive: true } });
    created += 1;
  }
  console.log(`testimonials: ${created} created, ${SAMPLE_REVIEWS.length - created} already existed`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
