import type { WhatsAppMessage } from '@prisma/client';
import { isWhatsAppConfigured } from '../../config/whatsapp';
import { deliverWhatsApp, WhatsAppError, type WhatsAppTemplateMessage } from '../../lib/whatsapp';
import type { DeliveryUpdate, WhatsAppOutboxRepository } from './whatsapp-outbox.repository';
import type { WhatsAppStatusUpdate } from './dto';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Wait after each failed attempt; when they run out the row is FAILED (5 attempts over about 7 hours). */
const RETRY_DELAYS = [MINUTE, 10 * MINUTE, 60 * MINUTE, 6 * 60 * MINUTE];
export const MAX_ATTEMPTS = RETRY_DELAYS.length + 1;
const BATCH = 5;
/** Longer than a whole batch of request timeouts. */
const LEASE = 5 * MINUTE;
/** An alert this old is no longer news. */
const STALE_DAYS = 2;
const KEEP_DAYS = 90;

export interface WhatsAppTransport {
  isConfigured: boolean;
  deliver: (message: WhatsAppTemplateMessage) => Promise<string>;
}

/** Sends the queued WhatsApp messages. At-least-once: a timeout after Meta accepted a message can repeat it. */
export class WhatsAppOutboxService {
  constructor(
    private repository: WhatsAppOutboxRepository,
    private transport: WhatsAppTransport = { isConfigured: isWhatsAppConfigured, deliver: deliverWhatsApp },
  ) {}

  /** Sends everything due and returns how many Meta accepted. */
  async processDue(): Promise<number> {
    if (!this.transport.isConfigured) return 0;
    let sent = 0;
    for (;;) {
      const rows = await this.repository.claimDue(BATCH, LEASE);
      for (const row of rows) if (await this.send(row)) sent++;
      if (rows.length < BATCH) return sent;
    }
  }

  private async send(row: WhatsAppMessage): Promise<boolean> {
    let providerMessageId: string;
    try {
      // Only a process that died mid-send leaves a row beyond its last attempt.
      if (row.attemptCount > MAX_ATTEMPTS) throw new WhatsAppError('Gave up: sending was interrupted too many times', false);
      providerMessageId = await this.transport.deliver({
        to: row.recipient,
        template: row.template,
        language: row.language,
        bodyParams: row.bodyParams,
        buttonParam: row.buttonParam,
        reference: row.id,
      });
    } catch (err) {
      const lastError = (err instanceof Error ? err.message : String(err)).slice(0, 1000);
      const delay = err instanceof WhatsAppError && !err.retryable ? undefined : RETRY_DELAYS[row.attemptCount - 1];
      await this.repository.finishAttempt(row, delay === undefined ? { status: 'FAILED', lastError } : { lastError, nextAttemptAt: new Date(Date.now() + delay) });
      console.error('Queued WhatsApp message failed', { id: row.id, relatedId: row.relatedId, attempt: row.attemptCount, final: delay === undefined, lastError });
      return false;
    }
    await this.repository.finishAttempt(row, { status: 'SENT', sentAt: new Date(), providerMessageId, lastError: null });
    return true;
  }

  /** Applies Meta's delivery updates. They can repeat, arrive out of order, or beat our own record of the send. */
  async applyStatuses(updates: WhatsAppStatusUpdate[]): Promise<void> {
    for (const u of updates) {
      const change = this.changeFor(u);
      if (!change) continue;
      const applied = await this.repository.applyDelivery({ reference: u.biz_opaque_callback_data, providerMessageId: u.id, ...change });
      if (applied && u.status === 'failed') console.error('WhatsApp message was not delivered', { providerMessageId: u.id, lastError: change.data.lastError });
    }
  }

  private changeFor(u: WhatsAppStatusUpdate): Pick<DeliveryUpdate, 'from' | 'data'> | null {
    const at = new Date(Number(u.timestamp) * 1000);
    switch (u.status) {
      case 'sent':
        return { from: ['PENDING'], data: { status: 'SENT', sentAt: at, lastError: null } };
      case 'delivered':
        return { from: ['PENDING', 'SENT'], data: { status: 'DELIVERED', deliveredAt: at, lastError: null } };
      case 'read':
        return { from: ['PENDING', 'SENT', 'DELIVERED'], data: { status: 'READ', readAt: at, lastError: null } };
      case 'failed': {
        const e = u.errors?.[0];
        const lastError = [`WhatsApp error ${e?.code ?? 'unknown'}: ${e?.title ?? 'not delivered'}`, e?.error_data?.details].filter(Boolean).join(' | ').slice(0, 1000);
        return { from: ['PENDING', 'SENT'], data: { status: 'FAILED', lastError } };
      }
      default:
        return null;
    }
  }

  /** Daily: gives up on alerts that are no longer news, and drops old rows. */
  async cleanUp(now = new Date()): Promise<void> {
    await this.repository.expirePending(new Date(now.getTime() - STALE_DAYS * DAY), `Not sent within ${STALE_DAYS} days`);
    await this.repository.deleteFinished(new Date(now.getTime() - KEEP_DAYS * DAY));
  }
}
