import jwt from 'jsonwebtoken';
import type { PrismaClient } from '@prisma/client';

/** An access token for `user` with a live session behind it, as a real sign-in would give. */
export async function sessionToken(prisma: PrismaClient, user: { id: string; email: string }): Promise<string> {
  const { id: sid } = await prisma.userSession.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 3_600_000) } });
  return jwt.sign({ userId: user.id, email: user.email, sid }, 'test-only', { expiresIn: '10m' });
}
