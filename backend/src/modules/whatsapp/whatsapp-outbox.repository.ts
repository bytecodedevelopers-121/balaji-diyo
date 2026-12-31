import { Prisma, PrismaClient, type WhatsAppMessage, type WhatsAppMessageStatus } from '@prisma/client';
import { isWhatsAppConfigured, whatsappConfig } from '../../config/whatsapp';
import type { StaffAlert } from './whatsapp.templates';

export interface QueueWhatsAppInput {
  template: string;
  language: string;
  recipients: string[];
  bodyParams: string[];
  buttonParam: string;
  relatedId: string;
}

/** Queues one row per recipient on the caller's transaction, so the message exists only if the change commits. */
export async function enqueueWhatsApp(tx: Prisma.TransactionClient, { recipients, ...message }: QueueWhatsAppInput): Promise<number> {
  const { count } = await tx.whatsAppMessage.createMany({ data: recipients.map((recipient) => ({ ...message, recipient })) });
  return count;
}

/** Queues an alert to every admin number. Does nothing while WhatsApp is switched off. */
export async function enqueueStaffAlert(tx: Prisma.TransactionClient, alert: StaffAlert): Promise<number> {
  const { adminRecipients: recipients, templateLanguage: language } = whatsappConfig;
  return isWhatsAppConfigured && recipients.length > 0 ? enqueueWhatsApp(tx, { ...alert, recipients, language }) : 0;
}

export interface DeliveryUpdate {
  /** Our row id, echoed by Meta. */
  reference?: string | undefined;
  providerMessageId: string;
  /** Only rows in one of these states change, which makes repeated and out-of-order updates harmless. */
  from: WhatsAppMessageStatus[];
  data: Prisma.WhatsAppMessageUpdateManyMutationInput;
}

export class WhatsAppOutboxRepository {
  constructor(private prisma: PrismaClient) {}

  /** Takes up to `limit` due rows; same locking and lease scheme as EmailOutboxRepository.claimDue. */
  async claimDue(limit: number, leaseMs: number): Promise<WhatsAppMessage[]> {
    return this.prisma.$transaction(async (tx) => {
      const due = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM whatsapp_messages
        WHERE status = 'PENDING' AND "nextAttemptAt" <= (now() AT TIME ZONE 'UTC')
        ORDER BY "nextAttemptAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED`;
      if (due.length === 0) return [];
      const where = { id: { in: due.map((r) => r.id) } };
      await tx.whatsAppMessage.updateMany({ where, data: { attemptCount: { increment: 1 }, nextAttemptAt: new Date(Date.now() + leaseMs) } });
      return tx.whatsAppMessage.findMany({ where, orderBy: { createdAt: 'asc' } });
    });
  }

  /** Records an attempt's outcome, unless the row was claimed again or a delivery update got there first. */
  finishAttempt(row: { id: string; attemptCount: number }, data: Prisma.WhatsAppMessageUpdateManyMutationInput) {
    return this.prisma.whatsAppMessage.updateMany({ where: { id: row.id, attemptCount: row.attemptCount, status: 'PENDING' }, data });
  }

  async applyDelivery(u: DeliveryUpdate): Promise<boolean> {
    const { count } = await this.prisma.whatsAppMessage.updateMany({
      where: {
        OR: [{ providerMessageId: u.providerMessageId }, ...(u.reference ? [{ id: u.reference }] : [])],
        status: { in: u.from },
      },
      data: { ...u.data, providerMessageId: u.providerMessageId },
    });
    return count > 0;
  }

  async expirePending(before: Date, reason: string): Promise<number> {
    const { count } = await this.prisma.whatsAppMessage.updateMany({
      where: { status: 'PENDING', createdAt: { lt: before } },
      data: { status: 'FAILED', lastError: reason },
    });
    return count;
  }

  async deleteFinished(before: Date): Promise<number> {
    const { count } = await this.prisma.whatsAppMessage.deleteMany({ where: { status: { not: 'PENDING' }, createdAt: { lt: before } } });
    return count;
  }
}
