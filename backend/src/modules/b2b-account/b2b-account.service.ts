import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { sendMail } from '../../lib/mail';

const TOKEN_TTL_MS = 60 * 60 * 1000;
const MAX_TOKENS_PER_HOUR = 3;
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Self-service password reset for agency (B2B partner) users. Staff passwords are reset by an administrator. */
export class B2BAccountService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Always resolves the same way whether or not the address exists, so the form can't be used to discover accounts.
   * The email goes out after the response work is done and never blocks it.
   */
  async requestReset(email: string): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, isActive: true, deletedAt: null, b2bPartnerId: { not: null } },
      select: { id: true, email: true, firstName: true },
    });
    if (!user) return;
    const recent = await this.prisma.b2BPasswordResetToken.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
    if (recent >= MAX_TOKENS_PER_HOUR) return;

    const token = randomBytes(32).toString('base64url');
    await this.prisma.b2BPasswordResetToken.create({ data: { userId: user.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MS) } });
    const base = (process.env.B2B_PORTAL_URL || 'http://localhost:3000').replace(/\/$/, '');
    const link = `${base}/b2b/reset-password?token=${encodeURIComponent(token)}`;
    void sendMail({
      to: user.email,
      subject: 'Reset your partner portal password',
      html: `<p>Hello${user.firstName ? ` ${user.firstName.replace(/[<>&"']/g, '')}` : ''},</p><p>We received a request to reset your password. This link works once and expires in 1 hour:</p><p><a href="${link}">Reset my password</a></p><p>If you didn't ask for this, you can ignore this email — your password stays the same.</p>`,
    });
  }

  async reset(token: string, newPassword: string): Promise<void> {
    const row = await this.prisma.b2BPasswordResetToken.findUnique({ where: { tokenHash: hash(token) } });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.');
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: of two concurrent uses only one flips usedAt.
      const claimed = await tx.b2BPasswordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.');
      await tx.user.update({ where: { id: row.userId }, data: { password: passwordHash } });
      // Any other outstanding links for this user are void now.
      await tx.b2BPasswordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } });
    });
  }
}
