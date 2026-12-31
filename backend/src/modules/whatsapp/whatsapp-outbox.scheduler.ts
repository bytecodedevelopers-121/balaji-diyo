import cron from 'node-cron';
import type { WhatsAppOutboxService } from './whatsapp-outbox.service';

/** Sends queued messages every 15 seconds and tidies the queue nightly. Safe to run in several processes at once. */
export function startWhatsAppOutboxScheduler(service: WhatsAppOutboxService, onError: (err: unknown) => void): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await service.processDue();
    } catch (err) {
      onError(err);
    } finally {
      running = false;
    }
  };
  cron.schedule('*/15 * * * * *', () => void run());
  cron.schedule('27 3 * * *', () => void service.cleanUp().catch(onError));
  void run();
}
