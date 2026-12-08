import { Prisma } from '@prisma/client';
import { B2BAuditLogRepository } from './b2b-audit-log.repository';
import { AuditLogQueryDtoType } from './dto';
import { ApiError } from '../../common/exceptions/api-error';
import { PaginationDto, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { toCsv } from '../b2b-common/b2b-csv';

const EXPORT_LIMIT = 5000;

export class B2BAuditLogService {
  constructor(private repository: B2BAuditLogRepository) {}

  /**
   * Agency scope = entries written by the agency's own users (loggerType 'user').
   * Staff / superadmin entries use loggerType 'admin' and can never match, even
   * when they concern this agency. Without `canViewAll` a user only sees their own.
   */
  private async buildWhere(partnerId: string, userId: string, canViewAll: boolean, dto: AuditLogQueryDtoType): Promise<Prisma.ActivityLogWhereInput> {
    let ids = canViewAll ? await this.repository.partnerUserIds(partnerId) : [userId];
    if (dto.userId) {
      if (!canViewAll && dto.userId !== userId) throw new ApiError(403, 'You can only view your own activity');
      ids = ids.filter((id) => id === dto.userId);
    }
    return {
      loggerType: 'user',
      loggerId: { in: ids },
      ...(dto.action ? { actionKey: { startsWith: dto.action } } : {}),
      ...(dto.from || dto.to
        ? { createdAt: { ...(dto.from ? { gte: new Date(`${dto.from}T00:00:00.000Z`) } : {}), ...(dto.to ? { lte: new Date(`${dto.to}T23:59:59.999Z`) } : {}) } }
        : {}),
    };
  }

  private async withActors<T extends { loggerId: string }>(logs: T[]) {
    const actors = await this.repository.findActors([...new Set(logs.map((l) => l.loggerId))]);
    const byId = new Map(actors.map((a) => [a.id, { id: a.id, name: [a.firstName, a.lastName].filter(Boolean).join(' ') || a.email, email: a.email, b2bRole: a.b2bRole }]));
    return logs.map((l) => ({ ...l, actor: byId.get(l.loggerId) ?? null }));
  }

  async list(partnerId: string, userId: string, canViewAll: boolean, dto: AuditLogQueryDtoType) {
    const where = await this.buildWhere(partnerId, userId, canViewAll, dto);
    const pagination = new PaginationQueryDto({ page: dto.page, perPage: dto.perPage });
    const [items, total] = await Promise.all([
      this.repository.findMany(where, { skip: pagination.skip, take: pagination.take }),
      this.repository.count(where),
    ]);
    return { ...PaginationDto.create({ items: await this.withActors(items), page: pagination.page, perPage: pagination.perPage, total }), scope: canViewAll ? 'agency' : 'self' };
  }

  async exportCsv(partnerId: string, userId: string, canViewAll: boolean, dto: AuditLogQueryDtoType): Promise<string> {
    const where = await this.buildWhere(partnerId, userId, canViewAll, dto);
    const rows = await this.withActors(await this.repository.findMany(where, { take: EXPORT_LIMIT }));
    return toCsv(
      ['When (UTC)', 'User', 'Email', 'Action', 'Description', 'IP'],
      rows.map((r) => [r.createdAt.toISOString(), r.actor?.name ?? '', r.actor?.email ?? '', r.actionKey ?? '', r.actionTitle ?? '', r.ipAddress ?? '']),
    );
  }
}
