import { z } from 'zod';

const line = (max: number) => z.string().trim().min(1, 'Required').max(max);

export const EmailContentDto = z.object({
  subject: line(200),
  heading: line(200),
  bodyHtml: z.string().min(1, 'Required').max(50_000),
  buttonLabel: line(60),
});
export type EmailContentDtoType = z.infer<typeof EmailContentDto>;

export const UpdateEmailTemplateDto = EmailContentDto.extend({
  recipients: z.array(z.string().trim().toLowerCase().email('Enter a valid email address').max(254)).max(20).transform((list) => [...new Set(list)]),
  isActive: z.boolean(),
  /** The version the editor loaded (0 = never edited). */
  version: z.number().int().min(0),
});
export type UpdateEmailTemplateDtoType = z.infer<typeof UpdateEmailTemplateDto>;

export const ResetEmailTemplateDto = z.object({ version: z.number().int().min(0) });
export type ResetEmailTemplateDtoType = z.infer<typeof ResetEmailTemplateDto>;

export const ListDeliveriesQueryDto = z.object({
  page: z.coerce.number().int().min(1).optional(),
  perPage: z.coerce.number().int().min(1).max(100).optional(),
  templateKey: z.string().max(80).optional(),
  status: z.enum(['PENDING', 'SENT', 'FAILED']).optional(),
});
export type ListDeliveriesQueryDtoType = z.infer<typeof ListDeliveriesQueryDto>;
