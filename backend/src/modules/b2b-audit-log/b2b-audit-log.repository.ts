import { Prisma, PrismaClient } from '@prisma/client';

export class B2BAuditLogRepository {
  constructor(private prisma: PrismaClient) {}

  /** Ids of every user belonging to the agency (used to scope entries to the agency's own users). */
  async partnerUserIds(partnerId: string): Promise<string[]> {
    const users = await this.prisma.user.findMany({ where: { b2bPartnerId: partnerId }, select: { id: true } });
    return users.map((u) => u.id);
  }

  findMany(where: Prisma.ActivityLogWhereInput, options?: { skip?: number; take?: number }) {
    return this.prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...options });
  }

  count(where: Prisma.ActivityLogWhereInput) {
    return this.prisma.activityLog.count({ where });
  }

  findActors(ids: string[]) {
    return this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, email: true, b2bRole: true },
    });
  }
}
