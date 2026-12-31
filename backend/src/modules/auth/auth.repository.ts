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

  /** The live session with its user; null once it was signed out or has expired. */
  findSession(id: string) {
    return this.prisma.userSession.findFirst({
      where: { id, expiresAt: { gt: new Date() }, user: { deletedAt: null } },
      include: { user: { include: { role: true } } },
    });
  }

  /** Starts a session, clearing out the user's expired ones. */
  async createSession(userId: string, expiresAt: Date): Promise<string> {
    await this.prisma.userSession.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } });
    const session = await this.prisma.userSession.create({ data: { userId, expiresAt }, select: { id: true } });
    return session.id;
  }

  async deleteSession(id: string) {
    await this.prisma.userSession.deleteMany({ where: { id } });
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
