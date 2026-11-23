import cron from 'node-cron';
import type { B2BBookingService } from './b2b-booking.service';

/**
 * Releases unpaid bookings, sends balance reminders and completes finished trips every 10 minutes (and once at
 * startup). Each job is a compare-and-set under the booking lock, so overlapping runs and multiple instances are safe.
 */
export function startBookingPaymentScheduler(service: B2BBookingService, onError: (err: unknown) => void): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await service.sweepPayments();
    } catch (err) {
      onError(err);
    } finally {
      running = false;
    }
  };
  cron.schedule('*/10 * * * *', () => void run());
  void run();
}
