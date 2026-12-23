import type { B2BUserRole, Prisma, PrismaClient } from '@prisma/client';

/**
 * Permission catalogue for agency (partner-scope) users. Same `action:subject`
 * shape as staff permissions, so the existing Role/Permission tables and the
 * role editor handle both. Subjects are prefixed `portal_` to keep them apart
 * from the staff-side `b2b_*` permissions.
 */
export const PARTNER_PERMISSIONS = [
  'read:portal_booking', 'create:portal_booking', 'update:portal_booking',
  'read:portal_finance', 'create:portal_finance', 'update:portal_finance',
  'read:portal_team', 'create:portal_team', 'update:portal_team',
  'update:portal_account',
  'read:portal_audit',
  'create:portal_traveller', 'delete:portal_traveller',
] as const;
export type PartnerPermission = (typeof PARTNER_PERMISSIONS)[number];

const BOOKING_DESK: PartnerPermission[] = ['read:portal_booking', 'create:portal_booking', 'update:portal_booking', 'create:portal_traveller'];

/** Default permission set per built-in agency role (mirrors the previous hard-coded role gates). */
export const PARTNER_ROLE_DEFS: Record<B2BUserRole, { roleName: string; description: string; permissions: PartnerPermission[] }> = {
  AGENCY_ADMIN: { roleName: 'B2B Agency Admin', description: 'Full access to the agency account', permissions: [...PARTNER_PERMISSIONS] },
  BOOKING_AGENT: { roleName: 'B2B Booking Agent', description: 'Creates and manages bookings and traveller details', permissions: BOOKING_DESK },
  FINANCE_MANAGER: { roleName: 'B2B Finance Manager', description: 'Wallet, payments, ledger and settlements', permissions: ['read:portal_booking', 'read:portal_finance', 'create:portal_finance', 'update:portal_finance'] },
  SALES_MARKETING: { roleName: 'B2B Sales & Marketing', description: 'Read-only access to catalogue and bookings', permissions: ['read:portal_booking'] },
  TOUR_OPERATOR: { roleName: 'B2B Tour Operator', description: 'Views bookings and fills in traveller details', permissions: ['read:portal_booking', 'create:portal_traveller'] },
};

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Idempotently upserts the DB role (and its permission rows) backing a built-in
 * agency role and returns its id. Self-healing: no seed run is needed first.
 */
export async function ensurePartnerRole(db: Db, b2bRole: B2BUserRole): Promise<{ id: string; name: string }> {
  const def = PARTNER_ROLE_DEFS[b2bRole];
  const links: { id: string }[] = [];
  for (const name of def.permissions) {
    const [action, subject] = name.split(':') as [string, string];
    const p = await db.permission.upsert({ where: { name }, update: {}, create: { action, subject, name }, select: { id: true } });
    links.push(p);
  }
  return db.role.upsert({
    where: { name: def.roleName },
    update: { permissions: { set: links }, scope: 'PARTNER' },
    create: { name: def.roleName, description: def.description, isSystem: true, scope: 'PARTNER', permissions: { connect: links } },
    select: { id: true, name: true },
  });
}

/**
 * Brings every built-in agency role's permission rows in line with PARTNER_ROLE_DEFS. Run at startup so a
 * permission added in code reaches existing agency users: otherwise a role created before it was added keeps
 * the old set, and e.g. an Agency Admin is refused the team, audit and finance pages.
 */
export async function syncBuiltInPartnerRoles(db: Db): Promise<void> {
  for (const role of Object.keys(PARTNER_ROLE_DEFS) as B2BUserRole[]) await ensurePartnerRole(db, role);
}
