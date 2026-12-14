import { Prisma, PrismaClient } from '@prisma/client';

export class ContactMessageRepository {
  constructor(private prisma: PrismaClient) {}

  create(data: Prisma.ContactMessageUncheckedCreateInput) {
    return this.prisma.contactMessage.create({ data });
  }

  /** id → title for the packages enquiries refer to (ContactMessage.packageId is a plain column, not a relation). */
  async findPackageTitles(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const packages = await this.prisma.package.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } });
    return new Map(packages.map((p) => [p.id, p.title]));
  }

  findById(id: string) {
    return this.prisma.contactMessage.findUnique({ where: { id } });
  }

  findMany(where: Prisma.ContactMessageWhereInput, options?: { skip?: number; take?: number }) {
    return this.prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, ...options });
  }

  count(where: Prisma.ContactMessageWhereInput) {
    return this.prisma.contactMessage.count({ where });
  }

  setRead(id: string, isRead: boolean) {
    return this.prisma.contactMessage.update({ where: { id }, data: { isRead } });
  }

  delete(id: string) {
    return this.prisma.contactMessage.delete({ where: { id } });
  }

  bulkDelete(ids: string[]) {
    return this.prisma.contactMessage.deleteMany({ where: { id: { in: ids } } });
  }
}
