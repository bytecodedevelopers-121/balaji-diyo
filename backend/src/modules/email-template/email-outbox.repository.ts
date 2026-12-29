import { Prisma, PrismaClient, type EmailOutbox } from '@prisma/client';

/** Queues one row per recipient on the caller's transaction, so the email exists only if the change commits. */
export async function enqueueEmail(
  tx: Prisma.TransactionClient,
  a: { templateKey: string; variables: Record<string, string>; relatedId: string; fallbackRecipients: string[] },
): Promise<number> {
  const template = await tx.emailTemplate.findUnique({ where: { key: a.templateKey }, select: { isActive: true, recipients: true } });
  if (template && !template.isActive) return 0;
  const recipients = template?.recipients.length ? template.recipients : a.fallbackRecipients;
  if (recipients.length === 0) {
    console.error('Email not queued: no recipients are configured', { templateKey: a.templateKey, relatedId: a.relatedId });
    return 0;
  }
  const { count } = await tx.emailOutbox.createMany({
    data: recipients.map((recipient) => ({ templateKey: a.templateKey, recipient, variables: a.variables, relatedId: a.relatedId })),
  });
  return count;
}

export class EmailOutboxRepository {
  constructor(private prisma: PrismaClient) {}

  /**
   * Takes up to `limit` due rows for this worker. Rows locked by another worker are skipped, and each claimed row is
   * pushed `leaseMs` into the future, so nobody else sends it meanwhile and it comes back if this process dies.
   */
  async claimDue(limit: number, leaseMs: number): Promise<EmailOutbox[]> {
    return this.prisma.$transaction(async (tx) => {
      const due = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM email_outbox
        WHERE status = 'PENDING' AND "nextAttemptAt" <= (now() AT TIME ZONE 'UTC')
        ORDER BY "nextAttemptAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
      if (due.length === 0) return [];
      const where = { id: { in: due.map((r) => r.id) } };
      await tx.emailOutbox.updateMany({ where, data: { attemptCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + leaseMs) } });
      return tx.emailOutbox.findMany({ where, orderBy: { createdAt: 'asc' } });
    });
  }

  /** Records an attempt's outcome, unless the row has been claimed again since. */
  finishAttempt(row: { id: string; attemptCount: number }, data: Prisma.EmailOutboxUpdateManyMutationInput) {
    return this.prisma.emailOutbox.updateMany({ where: { id: row.id, attemptCount: row.attemptCount, status: 'PENDING' }, data });
  }

  /** Puts a failed row back in the queue. False when it isn't failed (any more). */
  async requeue(id: string): Promise<boolean> {
    const { count } = await this.prisma.emailOutbox.updateMany({
      where: { id, status: 'FAILED' },
      data: { status: 'PENDING', attemptCount: 0, nextAttemptAt: new Date(), lastError: null },
    });
    return count > 0;
  }

  findMany(where: Prisma.EmailOutboxWhereInput, opts: { skip: number; take: number }) {
    return this.prisma.emailOutbox.findMany({ where, orderBy: { createdAt: 'desc' }, ...opts, omit: { variables: true } });
  }

  count(where: Prisma.EmailOutboxWhereInput) {
    return this.prisma.emailOutbox.count({ where });
  }

  async expirePending(before: Date, reason: string): Promise<number> {
    const { count } = await this.prisma.emailOutbox.updateMany({
      where: { status: 'PENDING', createdAt: { lt: before }, attemptCount: 0 },
      data: { status: 'FAILED', lastError: reason },
    });
    return count;
  }

  async deleteFinished(before: Date): Promise<number> {
    const { count } = await this.prisma.emailOutbox.deleteMany({ where: { status: { in: ['SENT', 'FAILED'] }, createdAt: { lt: before } } });
    return count;
  }
}
