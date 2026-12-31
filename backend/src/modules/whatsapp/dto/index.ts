import { z } from 'zod';

const StatusUpdate = z.object({
  id: z.string().min(1),
  status: z.string(),
  timestamp: z.string().regex(/^\d{1,12}$/),
  biz_opaque_callback_data: z.string().optional(),
  errors: z.array(z.object({
    code: z.number().optional(),
    title: z.string().optional(),
    error_data: z.object({ details: z.string().optional() }).optional(),
  })).optional(),
});
export type WhatsAppStatusUpdate = z.infer<typeof StatusUpdate>;

/** Only the delivery updates are read; incoming chats and other events have no `statuses`. */
export const WhatsAppWebhookDto = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({ statuses: z.array(z.unknown()).optional() }).optional(),
    })).optional(),
  })),
});

/** Every readable update in the payload. One odd entry must not make Meta resend the whole batch for days. */
export function readStatusUpdates(payload: z.infer<typeof WhatsAppWebhookDto>): WhatsAppStatusUpdate[] {
  return payload.entry
    .flatMap((e) => e.changes ?? [])
    .flatMap((c) => c.value?.statuses ?? [])
    .flatMap((s) => {
      const parsed = StatusUpdate.safeParse(s);
      return parsed.success ? [parsed.data] : [];
    });
}
