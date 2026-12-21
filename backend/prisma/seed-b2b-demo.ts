// prisma/seed-b2b-demo.ts
// DEMO DATA for trying the whole B2B flow locally. Idempotent (safe to re-run) — each demo record is created
// once, keyed by a fixed id / partner code / email, and never overwritten. Do NOT run in production.
//   npm run seed:b2b-demo
import "dotenv/config";
import fs from "fs";
import path from "path";
import bcrypt from "bcrypt";
import { PrismaClient, B2BUserRole, Prisma } from "@prisma/client";
import { ensurePartnerRole } from "../src/modules/b2b-common/b2b-permissions";
import { PrismaPg } from "@prisma/adapter-pg";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const DEMO_PASSWORD = "Demo@1234";
const DAY = 86_400_000;
const KYC_DIR = path.resolve(process.cwd(), "uploads", "private", "b2b-kyc");

async function ensureDemoPackage() {
  const type = await prisma.categoryType.upsert({ where: { key: "destination" }, update: {}, create: { key: "destination", name: "Destination" } });
  const category = (await prisma.category.findFirst({ where: { title: "Demo Destination", typeId: type.id } }))
    ?? (await prisma.category.create({ data: { title: "Demo Destination", typeId: type.id } }));

  const pkg = await prisma.package.upsert({
    where: { id: "demo-b2b-package" }, update: {},
    create: {
      id: "demo-b2b-package", title: "Demo Package — 5 Day Himalayan Journey", abstract: "Demo package for testing the B2B flow.",
      price: "1000", discount: "100", b2bNetPrice: "750", duration: "5", durationType: "days", destinationId: category.id,
    },
  });
  if ((await prisma.priceGroup.count({ where: { packageId: pkg.id } })) === 0) {
    await prisma.priceGroup.createMany({ data: [
      { packageId: pkg.id, packageTier: "Small group", minPeople: 1, maxPeople: 2, unitPrice: "900" },
      { packageId: pkg.id, packageTier: "Group", minPeople: 3, maxPeople: 10, unitPrice: "800", offerUnitPrice: "750", offerLabel: "Group offer" },
    ] });
  }

  const now = Date.now();
  const deps = [
    { id: "demo-dep-capped", days: 40, totalSeats: 10 }, // capacity + a dedicated allotment for the demo agency
    { id: "demo-dep-open", days: 60, totalSeats: null }, // uncapped: never runs out
    { id: "demo-dep-small", days: 90, totalSeats: 3 }, // tiny: easy to sell out / test conflicts
  ];
  for (const d of deps) {
    const date = new Date(now + d.days * DAY);
    await prisma.departure.upsert({
      where: { id: d.id },
      // Keep demo dates in the future on re-runs without touching seat counters.
      update: { departureDate: date },
      create: { id: d.id, packageId: pkg.id, departureDate: date, departureCost: "850", departureStatus: "available", totalSeats: d.totalSeats },
    });
  }
  return pkg;
}

interface DemoPartner {
  code: string; legalName: string; tradeName: string; email: string; status: "ACTIVE" | "SUSPENDED";
  wallet: string; creditLimit: string; verifiedKyc: boolean;
  users: { email: string; first: string; last: string; role: B2BUserRole }[];
}

const partners: DemoPartner[] = [
  {
    code: "DEMO-ACTIVE", legalName: "Himalaya Travels Pvt. Ltd. (demo)", tradeName: "Himalaya Travels", email: "info@himalaya-travels.example",
    status: "ACTIVE", wallet: "10000", creditLimit: "0", verifiedKyc: true,
    users: [
      { email: "admin@himalaya-travels.example", first: "Asha", last: "Admin", role: "AGENCY_ADMIN" },
      { email: "agent@himalaya-travels.example", first: "Bikash", last: "Agent", role: "BOOKING_AGENT" },
      { email: "finance@himalaya-travels.example", first: "Fiona", last: "Finance", role: "FINANCE_MANAGER" },
      { email: "sales@himalaya-travels.example", first: "Sunil", last: "Sales", role: "SALES_MARKETING" },
      { email: "operator@himalaya-travels.example", first: "Tashi", last: "Operator", role: "TOUR_OPERATOR" },
    ],
  },
  {
    code: "DEMO-CREDIT", legalName: "Summit Credit Tours (demo)", tradeName: "Summit Credit Tours", email: "info@summit-credit.example",
    status: "ACTIVE", wallet: "0", creditLimit: "3000", verifiedKyc: true, // credit-line partner: try the 80% alert
    users: [{ email: "admin@summit-credit.example", first: "Sita", last: "Summit", role: "AGENCY_ADMIN" }],
  },
  {
    code: "DEMO-SUSPENDED", legalName: "Everest New Agency (demo)", tradeName: "Everest New Agency", email: "info@everest-new.example",
    status: "SUSPENDED", wallet: "0", creditLimit: "0", verifiedKyc: false, // never verified: activating it needs a verified KYC document
    users: [{ email: "admin@everest-new.example", first: "Pema", last: "Suspended", role: "AGENCY_ADMIN" }],
  },
];

const MINI_PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

async function seedPartner(p: DemoPartner, passwordHash: string): Promise<boolean> {
  if (await prisma.b2BPartner.findUnique({ where: { partnerCode: p.code }, select: { id: true } })) return false;
  const docKey = `${p.code}/business-registration.pdf`;
  fs.mkdirSync(path.join(KYC_DIR, p.code), { recursive: true });
  fs.writeFileSync(path.join(KYC_DIR, docKey), MINI_PDF);

  await prisma.$transaction(async (tx) => {
    const partner = await tx.b2BPartner.create({
      data: {
        partnerCode: p.code, legalName: p.legalName, tradeName: p.tradeName, email: p.email, country: "Nepal", city: "Kathmandu",
        taxOrRegNumber: `DEMO-${p.code}`, status: p.status, creditLimit: p.creditLimit,
        ...(p.status === "ACTIVE" ? { kycVerifiedAt: new Date() } : {}),
        kycDocuments: { create: { docType: "BUSINESS_REGISTRATION", fileUrl: docKey, fileName: "business-registration.pdf", isVerified: p.verifiedKyc, verifiedAt: p.verifiedKyc ? new Date() : null } },
      },
    });
    for (const u of p.users) {
      await tx.user.create({ data: { email: u.email, password: passwordHash, firstName: u.first, lastName: u.last, roleId: (await ensurePartnerRole(tx, u.role)).id, isSuperAdmin: false, isActive: true, b2bPartnerId: partner.id, b2bRole: u.role } });
    }
    // Opening wallet balance goes through the ledger so the statement reconciles from day one.
    if (new Prisma.Decimal(p.wallet).gt(0)) {
      await tx.b2BLedgerEntry.create({ data: {
        partnerId: partner.id, account: "WALLET", direction: "CREDIT", entryType: "ADJUSTMENT", amount: p.wallet, currency: "USD",
        balanceAfter: p.wallet, creditUsedAfter: "0", description: "Demo opening balance",
      } });
      await tx.b2BPartner.update({ where: { id: partner.id }, data: { walletBalance: p.wallet } });
    }
  });
  return true;
}

// Internal staff logins for the built-in B2B desk roles (created by `prisma db seed`).
const STAFF_USERS = [
  { email: "b2b.finance@example.local", first: "Fatima", last: "Finance", roleName: "B2B Finance" },
  { email: "b2b.ops@example.local", first: "Omar", last: "Operations", roleName: "B2B Operations" },
];

async function seedStaffUsers(passwordHash: string) {
  for (const u of STAFF_USERS) {
    const role = await prisma.role.findUnique({ where: { name: u.roleName }, select: { id: true } });
    if (!role) { console.log(`⚠ role "${u.roleName}" is missing — run \`npx prisma db seed\` first; skipped ${u.email}`); continue; }
    await prisma.user.upsert({
      where: { email: u.email }, update: {},
      create: { email: u.email, password: passwordHash, firstName: u.first, lastName: u.last, roleId: role.id, isSuperAdmin: false, isActive: true },
    });
    console.log(`✅ staff ${u.roleName.padEnd(15)} ${u.email}`);
  }
}

async function main() {
  const pkg = await ensureDemoPackage();
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  await seedStaffUsers(hash);

  for (const p of partners) console.log(`${(await seedPartner(p, hash)) ? "✅ created" : "↺ exists "} partner ${p.code}`);

  // Contract + allotment for the main demo agency.
  const active = await prisma.b2BPartner.findUniqueOrThrow({ where: { partnerCode: "DEMO-ACTIVE" } });
  if ((await prisma.b2BPartnerContract.count({ where: { partnerId: active.id, packageId: pkg.id } })) === 0) {
    await prisma.b2BPartnerContract.create({ data: {
      partnerId: active.id, packageId: pkg.id, rateType: "NET", netUnitPrice: "700",
      validFrom: new Date(Date.now() - DAY), validTo: new Date(Date.now() + 365 * DAY), minPax: 1, maxPax: 8, cutoffHours: 48,
    } });
    console.log("✅ created contract (NET 700/pax)");
  }
  if (!(await prisma.b2BInventoryAllotment.findUnique({ where: { partnerId_departureId: { partnerId: active.id, departureId: "demo-dep-capped" } } }))) {
    await prisma.b2BInventoryAllotment.create({ data: { partnerId: active.id, departureId: "demo-dep-capped", allocatedSeats: 4, releaseBeforeHours: 72 } });
    console.log("✅ created allotment (4 seats on the capped departure)");
  }
  console.log(`\nDemo logins (password for all: ${DEMO_PASSWORD})`);
  for (const u of STAFF_USERS) console.log(`  STAFF         ${u.roleName.padEnd(16)} ${u.email}`);
  for (const p of partners) for (const u of p.users) console.log(`  ${p.code.padEnd(13)} ${u.role.padEnd(16)} ${u.email}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
