// prisma/seed-abc-content.ts
//
// Fills the "Equipment & Packing", "Practical Info" and "FAQs" sections of the Annapurna Base Camp Trek
// package (slug: annapurna-base-camp-trek), which are empty on its public page. The text is general
// trekking guidance written as a starting point: review it and edit it in the admin before launch.
//
// Safe to re-run: package fields are overwritten with the same text, and FAQs are looked up by question,
// created only if missing and linked to the package once. Nothing is deleted.
//
//   npm run seed:abc
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const SLUG = 'annapurna-base-camp-trek';

const PACKING_LIST = [
  '<h3>Clothing</h3>',
  '<ul>',
  '<li>Warm down or synthetic jacket (for evenings and mornings above 3,000 m)</li>',
  '<li>Waterproof and windproof jacket and trousers</li>',
  '<li>Base layers, two or three quick-drying trekking shirts and a fleece</li>',
  '<li>Trekking trousers, plus thermal leggings for the cold nights</li>',
  '<li>Warm hat, sun hat, gloves and a buff or scarf</li>',
  '<li>Trekking socks and light underwear for each day</li>',
  '</ul>',
  '<h3>Footwear</h3>',
  '<ul>',
  '<li>Broken-in waterproof trekking boots with good ankle support</li>',
  '<li>Light shoes or sandals for the teahouse evenings</li>',
  '<li>Gaiters if you travel early in the season, when snow may remain on the upper trail</li>',
  '</ul>',
  '<h3>Gear</h3>',
  '<ul>',
  '<li>Daypack of 25 to 35 litres; your porter carries the main bag</li>',
  '<li>Sleeping bag rated for low temperatures (can also be rented in Kathmandu or Pokhara)</li>',
  '<li>Trekking poles, headlamp with spare batteries and a 1 litre water bottle</li>',
  '<li>Sunglasses, high-factor sunscreen and lip balm</li>',
  '</ul>',
  '<h3>Health and personal items</h3>',
  '<ul>',
  '<li>Basic first-aid kit, blister plasters and any personal medicine</li>',
  '<li>Water purification tablets or a filter</li>',
  '<li>Toiletries, quick-dry towel, hand sanitiser and toilet paper</li>',
  '<li>Power bank and a charging cable; charging on the trail may cost extra</li>',
  '</ul>',
  '<h3>Documents</h3>',
  '<ul>',
  '<li>Passport with a copy, passport photos and travel insurance that covers trekking up to 4,500 m</li>',
  '</ul>',
].join('');

const TRIP_INFO = [
  '<h2>Best time to trek</h2>',
  '<p>The most reliable seasons are spring (March to May) and autumn (September to November), with clear mornings and stable weather. Rhododendrons bloom in spring; autumn gives the sharpest mountain views. Winter is cold at the top, and the monsoon (June to August) brings rain and leeches on the lower trail.</p>',
  '<h2>Permits</h2>',
  '<p>The trek needs an Annapurna Conservation Area Project (ACAP) entry permit and a TIMS card. We arrange both for you; please send a clear copy of your passport and passport-size photos before you travel.</p>',
  '<h2>Altitude and acclimatisation</h2>',
  '<p>Annapurna Base Camp sits at about 4,130 m. The itinerary rises gradually so your body can adjust. Walk slowly, drink plenty of water, and tell your guide at once about headaches, nausea or unusual tiredness. Your guide may change the plan or turn back if it is not safe to continue.</p>',
  '<h2>Accommodation and food</h2>',
  '<p>You stay in simple teahouses along the trail. Rooms are basic twin rooms with shared bathrooms, and rooms get colder and simpler the higher you go. Menus offer dal bhat, noodles, soups, eggs and bread. Hot showers and charging usually cost extra.</p>',
  '<h2>Fitness and walking days</h2>',
  '<p>Expect five to seven hours of walking most days, with long stone staircases on the way up and down. No climbing experience is needed, but regular walking or cardio training for a few weeks beforehand makes the trek far more enjoyable.</p>',
  '<h2>Insurance and money</h2>',
  '<p>Travel insurance covering high-altitude trekking and emergency helicopter evacuation is strongly recommended. Carry enough Nepali rupees in small notes for drinks, snacks, showers and tips, as there are no ATMs on the trail.</p>',
].join('');

const FAQS = [
  {
    question: 'How difficult is the Annapurna Base Camp trek?',
    answer:
      '<p>It is a moderate trek suitable for most reasonably fit people, including first-time trekkers. The challenge is the number of steps and the altitude rather than technical terrain. A few weeks of regular walking beforehand helps a lot.</p>',
  },
  {
    question: 'What is the best time of year to go?',
    answer:
      '<p>March to May and September to November are the best seasons, with clear skies and comfortable temperatures. Winters are cold at the top and the monsoon months bring rain and cloud.</p>',
  },
  {
    question: 'Do I need a permit?',
    answer:
      '<p>Yes. You need an ACAP entry permit and a TIMS card. We arrange both for you once we have a copy of your passport and passport photos.</p>',
  },
  {
    question: 'Can I get altitude sickness on this trek?',
    answer:
      '<p>It is possible above about 3,000 m for anyone, regardless of fitness. The itinerary gains height gradually, and your guide monitors the group. Walk slowly, drink plenty of water and report symptoms early.</p>',
  },
  {
    question: 'What kind of accommodation and food can I expect?',
    answer:
      '<p>You stay in simple teahouses with twin rooms and shared bathrooms. Meals are cooked on the spot, with dal bhat, noodles, soups, eggs and bread on most menus.</p>',
  },
  {
    question: 'Do I need travel insurance?',
    answer:
      '<p>Yes. Your policy should cover trekking up to 4,500 m and emergency helicopter evacuation. Please send us a copy before you travel.</p>',
  },
];

async function main() {
  const urlInfo = await prisma.urlInfo.findUnique({ where: { ownerType_urlSlug: { ownerType: 'package', urlSlug: SLUG } } });
  if (!urlInfo) throw new Error(`Package "${SLUG}" not found`);
  const packageId = urlInfo.ownerId;

  await prisma.package.update({
    where: { id: packageId },
    data: { packingListIntro: PACKING_LIST, tripInfoText: TRIP_INFO },
  });
  console.log('package: packing list and practical info updated');

  const faqIds: string[] = [];
  let created = 0;
  for (const [index, faq] of FAQS.entries()) {
    const existing = await prisma.groupFAQ.findFirst({ where: { question: faq.question } });
    if (existing) {
      faqIds.push(existing.id);
      continue;
    }
    const row = await prisma.groupFAQ.create({ data: { ...faq, faqOrder: index, isActive: true } });
    faqIds.push(row.id);
    created += 1;
  }
  await prisma.package.update({
    where: { id: packageId },
    data: { groupFaqs: { connect: faqIds.map((id) => ({ id })) } },
  });
  console.log(`faqs: ${created} created, ${FAQS.length - created} already existed, ${faqIds.length} linked to the package`);

  const response = await fetch(`${process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000'}/api/revalidate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': process.env.REVALIDATION_SECRET ?? '' },
    body: JSON.stringify({ tags: ['packages', `package:${SLUG}`], paths: [`/${SLUG}`] }),
  }).catch(() => null);
  console.log(response?.ok ? 'public page cache refreshed' : 'public page cache not refreshed (it will update on its own within 15 minutes)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
