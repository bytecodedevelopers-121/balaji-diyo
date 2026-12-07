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

const tiersSeed = [
  { code: "BRONZE", name: "Bronze", priorityOrder: 1, defaultRateType: "COMMISSIONABLE" as const, defaultCommissionPct: "8.00", defaultCreditLimit: "0", creditTermDays: 0, holdDurationMinutes: 30, slaResponseHours: 24, advancePct: "50.00", balanceDueDays: 30, advanceWindowHours: 24 },
  { code: "SILVER", name: "Silver", priorityOrder: 2, defaultRateType: "COMMISSIONABLE" as const, defaultCommissionPct: "10.00", defaultCreditLimit: "5000", creditTermDays: 15, holdDurationMinutes: 60, slaResponseHours: 12, advancePct: "40.00", balanceDueDays: 30, advanceWindowHours: 24 },
  { code: "GOLD", name: "Gold", priorityOrder: 3, defaultRateType: "COMMISSIONABLE" as const, defaultCommissionPct: "12.50", defaultCreditLimit: "20000", creditTermDays: 30, holdDurationMinutes: 120, slaResponseHours: 6, advancePct: "30.00", balanceDueDays: 30, advanceWindowHours: 24 },
  { code: "STRATEGIC", name: "Strategic", priorityOrder: 4, defaultRateType: "NET" as const, defaultCommissionPct: "15.00", defaultCreditLimit: "50000", creditTermDays: 45, holdDurationMinutes: 240, slaResponseHours: 2, advancePct: "20.00", balanceDueDays: 30, advanceWindowHours: 24 },
];

async function ensureBase() {
  for (const t of tiersSeed) await prisma.b2BPartnerTier.upsert({ where: { code: t.code }, update: {}, create: t });
  return prisma.role.upsert({
    where: { name: "B2B Partner" }, update: {},
    create: { name: "B2B Partner", description: "B2B agency user (no internal permissions)", isSystem: true },
  });
}

async function ensureDemoPackage() {
  const type = await prisma.categoryType.upsert({ where: { key: "destination" }, update: {}, create: { key: "destination", name: "Destination" } });
  const category = (await prisma.category.findFirst({ where: { title: "Demo Destination", typeId: type.id } }))
    ?? (await prisma.category.create({ data: { title: "Demo Destination", typeId: type.id } }));

  const pkg = await prisma.package.upsert({
    where: { id: "demo-b2b-package" }, update: {},
    create: {
      id: "demo-b2b-package", title: "Demo Package — 5 Day Himalayan Journey", abstract: "Demo package for testing the B2B flow.",
      price: "1000", discount: "100", duration: "5", durationType: "days", destinationId: category.id,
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
  code: string; legalName: string; tradeName: string; email: string; tier: string; status: "ACTIVE" | "PENDING_KYC";
  wallet: string; creditLimit: string; verifiedKyc: boolean;
  users: { email: string; first: string; last: string; role: B2BUserRole }[];
}

const partners: DemoPartner[] = [
  {
    code: "DEMO-ACTIVE", legalName: "Himalaya Travels Pvt. Ltd. (demo)", tradeName: "Himalaya Travels", email: "info@himalaya-travels.example", tier: "GOLD",
    status: "ACTIVE", wallet: "10000", creditLimit: "0", verifiedKyc: true,
    users: [
      { email: "admin@himalaya-travels.example", first: "Asha", last: "Admin", role: "AGENCY_ADMIN" },
      { email: "agent@himalaya-travels.example", first: "Bikash", last: "Agent", role: "BOOKING_AGENT" },
      { email: "finance@himalaya-travels.example", first: "Fiona", last: "Finance", role: "FINANCE_MANAGER" },
    ],
  },
  {
    code: "DEMO-CREDIT", legalName: "Summit Credit Tours (demo)", tradeName: "Summit Credit Tours", email: "info@summit-credit.example", tier: "STRATEGIC",
    status: "ACTIVE", wallet: "0", creditLimit: "3000", verifiedKyc: true, // credit-line partner: try the 80% alert
    users: [{ email: "admin@summit-credit.example", first: "Sita", last: "Summit", role: "AGENCY_ADMIN" }],
  },
  {
    code: "DEMO-PENDING", legalName: "Everest New Agency (demo)", tradeName: "Everest New Agency", email: "info@everest-new.example", tier: "BRONZE",
    status: "PENDING_KYC", wallet: "0", creditLimit: "0", verifiedKyc: false, // waiting in the admin KYC queue
    users: [{ email: "admin@everest-new.example", first: "Pema", last: "Pending", role: "AGENCY_ADMIN" }],
  },
];

const MINI_PDF = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

async function seedPartner(p: DemoPartner, roleId: string, passwordHash: string): Promise<boolean> {
  if (await prisma.b2BPartner.findUnique({ where: { partnerCode: p.code }, select: { id: true } })) return false;
  const tier = await prisma.b2BPartnerTier.findUniqueOrThrow({ where: { code: p.tier } });
  const docKey = `${p.code}/business-registration.pdf`;
  fs.mkdirSync(path.join(KYC_DIR, p.code), { recursive: true });
  fs.writeFileSync(path.join(KYC_DIR, docKey), MINI_PDF);

  await prisma.$transaction(async (tx) => {
    const partner = await tx.b2BPartner.create({
      data: {
        partnerCode: p.code, legalName: p.legalName, tradeName: p.tradeName, email: p.email, country: "Nepal", city: "Kathmandu",
        taxOrRegNumber: `DEMO-${p.code}`, status: p.status, tierId: tier.id, creditLimit: p.creditLimit,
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

async function main() {
  const role = await ensureBase();
  const pkg = await ensureDemoPackage();
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);

  for (const p of partners) console.log(`${(await seedPartner(p, role.id, hash)) ? "✅ created" : "↺ exists "} partner ${p.code}`);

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
  for (const p of partners) for (const u of p.users) console.log(`  ${p.code.padEnd(13)} ${u.role.padEnd(16)} ${u.email}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
