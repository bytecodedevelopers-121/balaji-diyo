import { z } from 'zod';
import { dayString } from '../../b2b-common/b2b-inputs';

const id = z.string().min(1).max(64);

export const ReportPeriodDto = z.object({ from: dayString.optional(), to: dayString.optional() });
export type ReportPeriodDtoType = z.infer<typeof ReportPeriodDto>;

export const DepartureReportQueryDto = z.object({
  from: dayString.optional(),
  to: dayString.optional(),
  packageId: id.optional(),
});
export type DepartureReportQueryDtoType = z.infer<typeof DepartureReportQueryDto>;

export const BookingsExportQueryDto = z.object({
  from: dayString.optional(),
  to: dayString.optional(),
  partnerId: id.optional(),
  packageId: id.optional(),
  departureId: id.optional(),
  status: z.enum(['PENDING_APPROVAL', 'PENDING_PAYMENT', 'CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED', 'CANCELLED', 'EXPIRED']).optional(),
  paymentStatus: z.enum(['UNPAID', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED']).optional(),
});
export type BookingsExportQueryDtoType = z.infer<typeof BookingsExportQueryDto>;

export const DepartureParamsDto = z.object({ id });
