import nodemailer, { type Transporter } from 'nodemailer';
import { mailConfig, isMailConfigured } from '../config/mail';
import { EMAIL_LOGO_CID, EMAIL_LOGO_PATH } from './email-template';

export interface SendMailParams {
  to: string;
  subject: string;
  html: string;
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: mailConfig.host,
      port: mailConfig.port,
      secure: mailConfig.secure,
      auth: { user: mailConfig.user, pass: mailConfig.password },
    });
  }
  return transporter;
}

/**
 * Sends one email via SMTP — fire-and-forget by design, same shape as
 * `revalidateFrontendTags` (this backend's other "best-effort side effect
 * that must never fail the mutation that triggered it" integration):
 * never throws, only logs. Resolves true once the message was handed to SMTP, false otherwise,
 * for callers that report the outcome (the admin "Email invoice" button). No-ops (with a log line) when SMTP isn't
 * configured — same "optional integration" pattern as PACO/GA4.
 */
export async function sendMail({ to, subject, html }: SendMailParams): Promise<boolean> {
  if (!isMailConfigured) {
    console.error('sendMail: SMTP not configured, skipping', { to, subject });
    return false;
  }

  try {
    const info = await getTransporter().sendMail({
      from: `"${mailConfig.fromName}" <${mailConfig.fromEmail}>`,
      to,
      subject,
      html,
      // Branded templates reference the logo as cid:brand-logo — embed it so it
      // shows without depending on a public image URL.
      attachments: html.includes(`cid:${EMAIL_LOGO_CID}`)
        ? [{ filename: 'logo.png', path: EMAIL_LOGO_PATH, cid: EMAIL_LOGO_CID }]
        : undefined,
    });
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      // Only Ethereal test accounts return a preview URL — real SMTP
      // providers don't, so this line is silent in production.
      console.error('sendMail: preview URL (Ethereal test account)', { to, subject, previewUrl });
    }
    return true;
  } catch (err) {
    console.error('sendMail: send failed', { to, subject, err });
    return false;
  }
}
