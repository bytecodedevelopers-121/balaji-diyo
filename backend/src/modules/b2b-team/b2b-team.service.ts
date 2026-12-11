import bcrypt from 'bcrypt';
import { ApiError } from '../../common/exceptions/api-error';
import { B2BTeamRepository } from './b2b-team.repository';
import type { InviteTeamMemberDtoType, UpdateTeamMemberDtoType, PartnerRoleDtoType } from './dto';
import { PARTNER_PERMISSIONS } from '../b2b-common/b2b-permissions';

export class B2BTeamService {
  constructor(private repository: B2BTeamRepository) {}

  list(partnerId: string) {
    return this.repository.list(partnerId);
  }

  async invite(partnerId: string, actorId: string, dto: InviteTeamMemberDtoType) {
    if (await this.repository.findUserByEmail(dto.email)) {
      throw new ApiError(409, 'An account with this email already exists');
    }
    if (!!dto.b2bRole === !!dto.roleId) throw new ApiError(400, 'Provide exactly one of b2bRole or roleId');
    let role: { id: string };
    if (dto.roleId) {
      const custom = await this.repository.findCustomRole(partnerId, dto.roleId);
      if (!custom) throw new ApiError(404, 'Role not found');
      role = custom;
    } else {
      role = await this.repository.ensurePartnerRole(dto.b2bRole!);
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    return this.repository.createMember(partnerId, actorId, {
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      b2bRole: dto.b2bRole ?? 'SALES_MARKETING', // custom roles carry the least-privileged label; access comes from the role
      roleId: role.id,
    });
  }

  /** Built-in roles plus this agency's custom ones, and the permissions an agency role may grant. */
  async roles(partnerId: string) {
    const roles = await this.repository.listRoles(partnerId);
    return {
      roles: roles.map((r) => ({ id: r.id, name: r.name, description: r.description, builtIn: r.b2bPartnerId === null, permissions: r.permissions.map((p) => p.name), members: r._count.users })),
      catalogue: PARTNER_PERMISSIONS,
    };
  }

  private validateRole(dto: PartnerRoleDtoType) {
    const allowed = new Set<string>(PARTNER_PERMISSIONS);
    const bad = dto.permissions.filter((p) => !allowed.has(p));
    if (bad.length) throw new ApiError(400, `Unknown permission: ${bad.join(', ')}`);
    if (/^B2B /i.test(dto.name)) throw new ApiError(400, 'Role names starting with "B2B" are reserved');
  }

  async createRole(partnerId: string, actorId: string, dto: PartnerRoleDtoType) {
    this.validateRole(dto);
    return this.repository.saveRole(partnerId, actorId, null, dto).catch(this.nameConflict);
  }

  async updateRole(partnerId: string, actorId: string, roleId: string, dto: PartnerRoleDtoType) {
    this.validateRole(dto);
    if (!(await this.repository.findCustomRole(partnerId, roleId))) throw new ApiError(404, 'Role not found');
    return this.repository.saveRole(partnerId, actorId, roleId, dto).catch(this.nameConflict);
  }

  async deleteRole(partnerId: string, roleId: string) {
    if (!(await this.repository.findCustomRole(partnerId, roleId))) throw new ApiError(404, 'Role not found');
    if ((await this.repository.countRoleMembers(roleId)) > 0) throw new ApiError(409, 'Reassign the members of this role first');
    await this.repository.deleteRole(roleId);
  }

  private nameConflict = (e: unknown): never => {
    if ((e as { code?: string })?.code === 'P2002') throw new ApiError(409, 'A role with this name already exists');
    throw e;
  };

  async update(partnerId: string, actorId: string, targetUserId: string, dto: UpdateTeamMemberDtoType) {
    if (dto.roleId && !(await this.repository.findCustomRole(partnerId, dto.roleId))) throw new ApiError(404, 'Role not found');
    const result = await this.repository.updateMember(partnerId, targetUserId, actorId, dto);
    if (result.kind === 'not_found') throw new ApiError(404, 'Team member not found');
    if (result.kind === 'last_admin') {
      throw new ApiError(409, 'Cannot demote or deactivate the last active agency admin');
    }
    return result.user;
  }
}
