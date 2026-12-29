import { Prisma, PrismaClient, type EmailTemplate } from '@prisma/client';

export type EmailTemplateData = Pick<EmailTemplate, 'subject' | 'heading' | 'bodyHtml' | 'buttonLabel' | 'recipients' | 'isActive'>;

export class EmailTemplateRepository {
  constructor(private prisma: PrismaClient) {}

  findMany() {
    return this.prisma.emailTemplate.findMany();
  }

  findByKey(key: string) {
    return this.prisma.emailTemplate.findUnique({ where: { key } });
  }

  findUserName(id: string) {
    return this.prisma.user.findUnique({ where: { id }, select: { firstName: true, lastName: true, email: true } });
  }

  /** Saves on top of `version` with its activity-log entry. False when someone else saved first. */
  async save(key: string, version: number, data: EmailTemplateData, userId: string, log: Prisma.ActivityLogUncheckedCreateInput): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } =
        version === 0
          ? await tx.emailTemplate.createMany({ data: [{ key, ...data, updatedById: userId }], skipDuplicates: true })
          : await tx.emailTemplate.updateMany({ where: { key, version }, data: { ...data, updatedById: userId, version: { increment: 1 } } });
      if (count === 0) return false;
      await tx.activityLog.create({ data: log });
      return true;
    });
  }
}
