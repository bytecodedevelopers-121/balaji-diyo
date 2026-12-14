import { z } from 'zod';
import { booleanQueryParam } from '../../common/dto/zod-helpers';
import { dayString } from '../b2b-common/b2b-inputs';

const id = z.string().min(1).max(64);

// All filters are optional and combine with AND. from/to apply to the TRAVEL start date.
export const DashboardFilterDto = z.object({
  destinationId: id.optional(),
  packageId: id.optional(),
  partnerId: id.optional(),
  q: z.string().trim().max(100).optional(), // agency name / code
  from: dayString.optional(),
  to: dayString.optional(),
  status: z.enum(['PENDING_APPROVAL', 'CHANGES_REQUESTED', 'CONFIRMED', 'AMENDMENT_REQUESTED', 'COMPLETED']).optional(),
  includePast: booleanQueryParam.optional(),
});
export type DashboardFilterDtoType = z.infer<typeof DashboardFilterDto>;

export const DashboardAgenciesQueryDto = DashboardFilterDto.extend({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(15),
});
export type DashboardAgenciesQueryDtoType = z.infer<typeof DashboardAgenciesQueryDto>;

export const DashboardBookingsQueryDto = DashboardFilterDto.omit({ partnerId: true, q: true }).extend({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(15),
});
export type DashboardBookingsQueryDtoType = z.infer<typeof DashboardBookingsQueryDto>;

export const PartnerIdParamsDto = z.object({ partnerId: id });
