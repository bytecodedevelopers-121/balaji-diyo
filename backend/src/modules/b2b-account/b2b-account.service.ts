import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { sendMail } from '../../lib/mail';
import { b2bPortalLink } from '../../config/portal';
import { buildAuditEntry } from '../b2b-common/b2b-audit';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const hash = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Self-service password reset for agency (B2B partner) users. Staff passwords are reset by an administrator. */
export class B2BAccountService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Staff-issued: agency users cannot reset their own password. Staff pick the user in the admin panel and get a
   * one-time link (valid 24 hours) to pass on; it is also emailed when mail is configured. Any earlier outstanding
   * link for that user is voided. Scoped to `partnerId`, so a user id from another agency is simply "not found".
   */
  async issueReset(adminId: string, partnerId: string, userId: string): Promise<{ setupLink: string; email: string; expiresAt: Date }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, b2bPartnerId: partnerId, deletedAt: null },
      select: { id: true, email: true, firstName: true, isActive: true },
    });
    if (!user) throw new ApiError(404, 'User not found');
    if (!user.isActive) throw new ApiError(409, 'This user is deactivated; activate them first');

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    await this.prisma.$transaction(async (tx) => {
      await tx.b2BPasswordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
      await tx.b2BPasswordResetToken.create({ data: { userId: user.id, tokenHash: hash(token), expiresAt } });
      await tx.activityLog.create({
        data: buildAuditEntry({
          actorType: 'admin', actorId: adminId, action: 'partner.password_reset_issued', title: 'Password reset link issued', category: 'b2b_partner', categoryId: partnerId,
          data: { userId: user.id, email: user.email },
        }),
      });
    });
    const setupLink = b2bPortalLink(`/b2b/reset-password?token=${encodeURIComponent(token)}`);
    void sendMail({
      to: user.email,
      subject: 'Reset your partner portal password',
      html: `<p>Hello${user.firstName ? ` ${user.firstName.replace(/[<>&"']/g, '')}` : ''},</p><p>Our team issued a password reset for your partner portal account. This link works once and expires in 24 hours:</p><p><a href="${setupLink}">Choose a new password</a></p>`,
    });
    return { setupLink, email: user.email, expiresAt };
  }

  async reset(token: string, newPassword: string): Promise<void> {
    const row = await this.prisma.b2BPasswordResetToken.findUnique({ where: { tokenHash: hash(token) } });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) throw new ApiError(400, 'This reset link is invalid or has expired. Ask our team to issue a new one.');
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.$transaction(async (tx) => {
      // Compare-and-set: of two concurrent uses only one flips usedAt.
      const claimed = await tx.b2BPasswordResetToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw new ApiError(400, 'This reset link is invalid or has expired. Ask our team to issue a new one.');
      await tx.user.update({ where: { id: row.userId }, data: { password: passwordHash, mustChangePassword: false, tempPasswordExpiresAt: null, passwordChangedAt: new Date() } });
      // Any other outstanding links for this user are void now.
      await tx.b2BPasswordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } });
    });
  }
}
