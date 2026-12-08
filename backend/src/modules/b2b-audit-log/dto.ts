import { z } from 'zod';

export const AuditLogQueryDto = z.object({
  page: z.string().optional(),
  perPage: z.string().optional(),
  userId: z.string().optional(),
  action: z.string().optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type AuditLogQueryDtoType = z.infer<typeof AuditLogQueryDto>;
