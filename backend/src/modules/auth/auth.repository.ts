import { Prisma, PrismaClient } from '@prisma/client';

export class AuthRepository {
  constructor(private prisma: PrismaClient) {}

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email, deletedAt: null },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id, deletedAt: null },
      include: {
        role: {
          include: {
            permissions: true,
          },
        },
      },
    });
  }

  async updateLastLogin(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }

  async recordAuthEvent(entry: Prisma.ActivityLogUncheckedCreateInput) {
    await this.prisma.activityLog.create({ data: entry });
  }
}
