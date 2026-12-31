import { whatsappConfig } from '../config/whatsapp';

const TIMEOUT_MS = 15_000;

/**
 * Meta error codes where sending the same message again cannot work: bad parameters, an undeliverable recipient, or a
 * template that is missing or disabled. Everything else is retried, including an expired token (190), so alerts still
 * go out once staff fix it. https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
 */
const PERMANENT_CODES = new Set([
  100, 130403, 131008, 131009, 131021, 131026, 131030, 131050, 131051,
  132000, 132001, 132005, 132007, 132012, 132016, 132018,
]);

export class WhatsAppError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly code: number | null = null) {
    super(message);
    this.name = 'WhatsAppError';
  }
}

export interface WhatsAppTemplateMessage {
  to: string;
  template: string;
  language: string;
  bodyParams: string[];
  /** Appended to the URL of the template's first button. */
  buttonParam: string;
  /** Returned by Meta in the delivery updates, so they can be matched to our row. */
  reference: string;
}

interface GraphResponse {
  messages?: { id?: string }[];
  error?: { message?: string; code?: number; error_data?: { details?: string }; fbtrace_id?: string };
}

/** Meta refuses parameters that are empty or contain line breaks, tabs or long runs of spaces. */
export function templateText(value: string, max = 100): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (!clean) return '—';
  const chars = [...clean];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : clean;
}

const textParams = (values: string[]) => values.map((v) => ({ type: 'text', text: templateText(v) }));

/** Sends one approved template and returns Meta's message id. Accepted is not delivered: that arrives on the webhook. */
export async function deliverWhatsApp(m: WhatsAppTemplateMessage): Promise<string> {
  const { apiVersion, phoneNumberId, accessToken } = whatsappConfig;
  let res: Response;
  let raw: string;
  try {
    res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: m.to,
        type: 'template',
        biz_opaque_callback_data: m.reference,
        template: {
          name: m.template,
          language: { code: m.language },
          components: [
            { type: 'body', parameters: textParams(m.bodyParams) },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: encodeURIComponent(m.buttonParam) }] },
          ],
        },
      }),
    });
    raw = await res.text();
  } catch (err) {
    throw new WhatsAppError(`Could not reach WhatsApp: ${err instanceof Error ? err.message : String(err)}`, true);
  }

  let body: GraphResponse | null = null;
  try {
    body = JSON.parse(raw) as GraphResponse | null;
  } catch {
    // A proxy or outage page; reported below by its HTTP status.
  }
  const id = body?.messages?.[0]?.id;
  if (res.ok && id) return id;

  const e = body?.error;
  if (!e) throw new WhatsAppError(`Unexpected WhatsApp response (HTTP ${res.status})`, true);
  const code = e.code ?? null;
  const parts = [`WhatsApp error ${code ?? res.status}: ${e.message ?? 'unknown'}`, e.error_data?.details, e.fbtrace_id && `trace ${e.fbtrace_id}`];
  throw new WhatsAppError(parts.filter(Boolean).join(' | '), code === null || !PERMANENT_CODES.has(code), code);
}
