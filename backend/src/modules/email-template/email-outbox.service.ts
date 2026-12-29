import type { EmailOutbox } from '@prisma/client';
import { isMailConfigured, mailConfig } from '../../config/mail';
import { deliverMail, type SendMailParams } from '../../lib/mail';
import { EmailOutboxRepository } from './email-outbox.repository';
import { EmailTemplateRepository } from './email-template.repository';
import { findDefinition } from './email-template.definitions';
import { renderTemplate } from './email-template.render';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Wait after each failed attempt; when they run out the row is FAILED (5 attempts over about 7 hours). */
const RETRY_DELAYS = [MINUTE, 10 * MINUTE, 60 * MINUTE, 6 * 60 * MINUTE];
export const MAX_ATTEMPTS = RETRY_DELAYS.length + 1;
const BATCH = 5;
/** Longer than a whole batch of SMTP timeouts. */
const LEASE = 10 * MINUTE;
const KEEP_DAYS = 90;
const STALE_DAYS = 7;

export interface MailTransport {
  isConfigured: boolean;
  deliver: (mail: SendMailParams) => Promise<void>;
}

/** Sends the queued emails. Delivery is at-least-once: a crash right after SMTP accepts one can repeat it. */
export class EmailOutboxService {
  constructor(
    private repository: EmailOutboxRepository,
    private templates: EmailTemplateRepository,
    private transport: MailTransport = { isConfigured: isMailConfigured, deliver: deliverMail },
  ) {}

  /** Sends everything due. Without SMTP settings the queue simply waits. Returns how many were sent. */
  async processDue(): Promise<number> {
    if (!this.transport.isConfigured) return 0;
    let sent = 0;
    for (;;) {
      const rows = await this.repository.claimDue(BATCH, LEASE);
      for (const row of rows) if (await this.send(row)) sent++;
      if (rows.length < BATCH) return sent;
    }
  }

  private async send(row: EmailOutbox): Promise<boolean> {
    let subject: string;
    try {
      // Only a process that died mid-send leaves a row beyond its last attempt.
      if (row.attemptCount > MAX_ATTEMPTS) throw new Error('Gave up: sending was interrupted too many times');
      const mail = await this.render(row);
      subject = mail.subject;
      const domain = mailConfig.fromEmail.split('@')[1] || 'localhost';
      await this.transport.deliver({ to: row.recipient, ...mail, messageId: `<${row.id}@${domain}>` });
    } catch (err) {
      const lastError = (err instanceof Error ? err.message : String(err)).slice(0, 1000);
      const delay = RETRY_DELAYS[row.attemptCount - 1];
      await this.repository.finishAttempt(row, delay === undefined ? { status: 'FAILED', lastError } : { lastError, nextAttemptAt: new Date(Date.now() + delay) });
      console.error('Queued email failed', { id: row.id, templateKey: row.templateKey, attempt: row.attemptCount, final: delay === undefined, lastError });
      return false;
    }
    await this.repository.finishAttempt(row, { status: 'SENT', sentAt: new Date(), subject, lastError: null });
    return true;
  }

  /** Uses the saved wording as it is now, so fixing a template also fixes the emails still waiting. */
  private async render(row: EmailOutbox): Promise<{ subject: string; html: string }> {
    const definition = findDefinition(row.templateKey);
    if (!definition) throw new Error(`Unknown email template ${row.templateKey}`);
    const values = row.variables as Record<string, string>;
    const saved = await this.templates.findByKey(row.templateKey);
    if (saved) {
      try {
        return renderTemplate(definition, saved, values);
      } catch (err) {
        console.error('Saved email template could not be used, sending the default', { templateKey: row.templateKey, err });
      }
    }
    return renderTemplate(definition, definition.defaults, values);
  }

  /** Daily: drops old rows, and gives up on ones that never got a chance so late SMTP setup can't release a flood of old news. */
  async cleanUp(now = new Date()): Promise<void> {
    await this.repository.expirePending(new Date(now.getTime() - STALE_DAYS * DAY), `Not sent within ${STALE_DAYS} days`);
    await this.repository.deleteFinished(new Date(now.getTime() - KEEP_DAYS * DAY));
  }
}
