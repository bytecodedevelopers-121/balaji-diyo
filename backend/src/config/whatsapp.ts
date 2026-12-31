// WhatsApp Business (Meta Cloud API) staff alerts. Optional, like config/mail.ts and config/paco.ts:
// until it is enabled and complete, bookings work as before and nothing is queued.
const text = (key: string): string => (process.env[key] ?? '').trim();

/** Comma-separated numbers in international format; "+", spaces and dashes are dropped, as Meta expects digits only. */
export function parseRecipients(raw: string): string[] {
  const numbers: string[] = [];
  for (const entry of raw.split(',').map((e) => e.trim()).filter(Boolean)) {
    const digits = entry.replace(/[\s()+-]/g, '');
    if (/^[1-9]\d{7,14}$/.test(digits)) numbers.push(digits);
    else console.error('WHATSAPP_ADMIN_RECIPIENTS: ignoring a number that is not in international format', { endsWith: entry.slice(-3) });
  }
  return [...new Set(numbers)];
}

export const whatsappConfig = {
  apiVersion: text('WHATSAPP_API_VERSION') || 'v25.0',
  phoneNumberId: text('WHATSAPP_PHONE_NUMBER_ID'),
  accessToken: text('WHATSAPP_ACCESS_TOKEN'),
  /** Approved templates; their parameters are listed in modules/whatsapp/whatsapp.templates.ts. */
  bookingTemplate: text('WHATSAPP_BOOKING_TEMPLATE') || 'b2b_booking_approval',
  paymentTemplate: text('WHATSAPP_PAYMENT_TEMPLATE') || 'b2b_payment_approval',
  templateLanguage: text('WHATSAPP_TEMPLATE_LANGUAGE') || 'en_US',
  adminRecipients: parseRecipients(text('WHATSAPP_ADMIN_RECIPIENTS')),
  /** Signs Meta's webhook calls. */
  appSecret: text('WHATSAPP_APP_SECRET'),
  /** Our own random string, repeated in Meta's webhook settings. */
  webhookVerifyToken: text('WHATSAPP_WEBHOOK_VERIFY_TOKEN'),
};

const wanted = text('WHATSAPP_ENABLED') === 'true';

export const isWhatsAppConfigured = Boolean(wanted && whatsappConfig.phoneNumberId && whatsappConfig.accessToken);

if (wanted && !(isWhatsAppConfigured && whatsappConfig.adminRecipients.length))
  console.error('WHATSAPP_ENABLED is true, but WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN or WHATSAPP_ADMIN_RECIPIENTS is missing: no alerts will be sent');
