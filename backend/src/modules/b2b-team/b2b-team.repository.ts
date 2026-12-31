import { Prisma, PrismaClient, B2BUserRole } from '@prisma/client';
import { ensurePartnerRole } from '../b2b-common/b2b-permissions';
import { buildAuditEntry } from '../b2b-common/b2b-audit';
import { teamUserSelect } from '../b2b-common/b2b-partner.mapper';

export type UpdateMemberResult =
  | { kind: 'not_found' }
  | { kind: 'last_admin' }
  | { kind: 'ok'; user: Prisma.UserGetPayload<{ select: typeof teamUserSelect }> };

export class B2BTeamRepository {
  constructor(private prisma: PrismaClient) {}

  list(partnerId: string) {
    return this.prisma.user.findMany({
      where: { b2bPartnerId: partnerId, deletedAt: null },
      select: teamUserSelect,
      orderBy: { createdAt: 'asc' },
    });
  }

  findUserByEmail(email: string) {
    return this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
  }

  ensurePartnerRole(b2bRole: B2BUserRole = 'AGENCY_ADMIN') {
    return ensurePartnerRole(this.prisma, b2bRole);
  }

  findPartnerName(partnerId: string) {
    return this.prisma.b2BPartner.findUnique({ where: { id: partnerId }, select: { legalName: true, tradeName: true } });
  }

  findCustomRole(partnerId: string, roleId: string) {
    return this.prisma.role.findFirst({ where: { id: roleId, b2bPartnerId: partnerId, scope: 'PARTNER' }, select: { id: true, name: true } });
  }

  /** Built-in roles are shared by every agency, so members are counted within this one. */
  listRoles(partnerId: string) {
    return this.prisma.role.findMany({
      where: { scope: 'PARTNER', OR: [{ b2bPartnerId: partnerId }, { b2bPartnerId: null, isSystem: true, name: { not: 'B2B Partner' } }] },
      select: { id: true, name: true, description: true, isSystem: true, b2bPartnerId: true, permissions: { select: { name: true } }, _count: { select: { users: { where: { b2bPartnerId: partnerId, deletedAt: null } } } } },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  async saveRole(partnerId: string, actorId: string, id: string | null, data: { name: string; description?: string; permissions: string[] }) {
    const links: { id: string }[] = [];
    for (const name of data.permissions) {
      const [action, subject] = name.split(':') as [string, string];
      links.push(await this.prisma.permission.upsert({ where: { name }, update: {}, create: { action, subject, name }, select: { id: true } }));
    }
    const role = id
      ? await this.prisma.role.update({ where: { id }, data: { name: data.name, description: data.description ?? null, permissions: { set: links } }, select: { id: true, name: true } })
      : await this.prisma.role.create({ data: { name: data.name, description: data.description, scope: 'PARTNER', b2bPartnerId: partnerId, isSystem: false, permissions: { connect: links } }, select: { id: true, name: true } });
    await this.prisma.activityLog.create({
      data: buildAuditEntry({ actorType: 'user', actorId, action: id ? 'team.role_updated' : 'team.role_created', title: 'Agency role saved', category: 'b2b_partner', categoryId: partnerId, data: { roleId: role.id, permissions: data.permissions } }),
    });
    return role;
  }

  countRoleMembers(roleId: string) {
    return this.prisma.user.count({ where: { roleId, deletedAt: null } });
  }

  deleteRole(roleId: string) {
    return this.prisma.role.delete({ where: { id: roleId } });
  }

  createMember(
    partnerId: string,
    actorId: string,
    data: { email: string; passwordHash: string; firstName: string; lastName: string; b2bRole: B2BUserRole; roleId: string; customRole?: boolean },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          password: data.passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          roleId: data.roleId,
          isSuperAdmin: false,
          isActive: true,
          b2bPartnerId: partnerId,
          b2bRole: data.b2bRole,
        },
        select: teamUserSelect,
      });
      await tx.activityLog.create({
        data: buildAuditEntry({
          actorType: 'user', actorId, action: 'team.member_invited', title: 'Team member invited',
          category: 'b2b_partner', categoryId: partnerId, data: { userId: user.id, b2bRole: data.b2bRole },
        }),
      });
      return user;
    });
  }

  /**
   * Locks the partner row so two concurrent demotions/deactivations of the
   * last two AGENCY_ADMINs serialize, then refuses any change that would leave
   * the agency without an active AGENCY_ADMIN. Target lookup is scoped to
   * `partnerId`, so another tenant's user id is simply "not found".
   */
  updateMember(partnerId: string, targetUserId: string, actorId: string, patch: { b2bRole?: B2BUserRole; roleId?: string; isActive?: boolean; seeAllBookings?: boolean | null }): Promise<UpdateMemberResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM b2b_partners WHERE id = ${partnerId} FOR UPDATE`;

      const target = await tx.user.findFirst({
        where: { id: targetUserId, b2bPartnerId: partnerId, deletedAt: null },
        select: { id: true, b2bRole: true, isActive: true },
      });
      if (!target) return { kind: 'not_found' } as const;

      // A custom role keeps the least-privileged built-in label; its real access comes from the role's permissions.
      const nextRole: B2BUserRole | null = patch.roleId ? 'SALES_MARKETING' : (patch.b2bRole ?? target.b2bRole);
      const nextActive = patch.isActive ?? target.isActive;
      const wasActiveAdmin = target.b2bRole === 'AGENCY_ADMIN' && target.isActive;
      const willBeActiveAdmin = nextRole === 'AGENCY_ADMIN' && nextActive;
      if (wasActiveAdmin && !willBeActiveAdmin) {
        const otherAdmins = await tx.user.count({
          where: { b2bPartnerId: partnerId, deletedAt: null, isActive: true, b2bRole: 'AGENCY_ADMIN', id: { not: target.id } },
        });
        if (otherAdmins === 0) return { kind: 'last_admin' } as const;
      }

      const roleId = patch.roleId ?? (patch.b2bRole ? (await ensurePartnerRole(tx, patch.b2bRole)).id : undefined);
      const user = await tx.user.update({
        where: { id: target.id },
        data: { ...(roleId ? { roleId } : {}), b2bRole: nextRole, isActive: nextActive },
        select: teamUserSelect,
      });
      await tx.activityLog.create({
        data: buildAuditEntry({
          actorType: 'user', actorId, action: 'team.member_updated', title: 'Team member updated',
          category: 'b2b_partner', categoryId: partnerId,
          data: { userId: target.id, from: { b2bRole: target.b2bRole, isActive: target.isActive }, to: { b2bRole: nextRole, isActive: nextActive } },
        }),
      });
      return { kind: 'ok', user } as const;
    });
  }
}
