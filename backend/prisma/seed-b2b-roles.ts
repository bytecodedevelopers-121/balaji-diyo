// Idempotent. Creates the DB roles/permissions for the built-in agency roles and
// points every existing partner user's roleId at the role matching their b2bRole.
import "dotenv/config";
import { PrismaClient, B2BUserRole } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { ensurePartnerRole } from "../src/modules/b2b-common/b2b-permissions";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  for (const b2bRole of Object.values(B2BUserRole)) {
    const role = await ensurePartnerRole(prisma, b2bRole);
    const { count } = await prisma.user.updateMany({ where: { b2bPartnerId: { not: null }, b2bRole }, data: { roleId: role.id } });
    console.log(`✅ ${role.name}: ${count} user(s) linked`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
