import cron from 'node-cron';
import type { EmailOutboxService } from './email-outbox.service';

/** Sends queued emails every 30 seconds and tidies the queue nightly. Safe to run in several processes at once. */
export function startEmailOutboxScheduler(service: EmailOutboxService, onError: (err: unknown) => void): void {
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
  cron.schedule('*/30 * * * * *', () => void run());
  cron.schedule('17 3 * * *', () => void service.cleanUp().catch(onError));
  void run();
}
