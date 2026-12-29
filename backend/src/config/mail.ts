// SMTP config for booking-notification emails — same "optional, degrades
// cleanly" shape already established twice in this codebase (see
// config/paco.ts, config/googleAnalytics.ts): without credentials, the
// mail module logs and skips instead of crashing anything that triggers
// it. No live SMTP account exists yet — see lib/mail.ts's own comment on
// the Ethereal dev/test account standing in until real ones arrive.
export interface MailConfig {
  host: string;
  port: number;
  /** TLS from the first byte (port 465). false = STARTTLS upgrade (port 587). */
  secure: boolean;
  user: string;
  password: string;
  fromEmail: string;
  fromName: string;
  /** Who receives the "new booking" alert — separate from send-capability itself, since a missing admin address should only skip *that* email, not the customer's. */
  adminEmail: string;
  /** Who receives the "new enquiry" alert (contact-message module — every
   *  form on the site that's ever called "the enquiry form" in code
   *  comments funnels into this one backend module: the main Contact
   *  page, a package's "Enquire Now" modal, blog/trekking-route "Ask a
   *  Question"). ENQUIRY_ADMIN_EMAILS may be comma-separated (Nodemailer's
   *  `to` accepts that); falls back to BOOKING_ADMIN_EMAIL. */
  enquiryAdminEmails: string;
}

export const mailConfig: MailConfig = {
  host: process.env.SMTP_HOST ?? '',
  port: Number(process.env.SMTP_PORT) || 587,
  user: process.env.SMTP_USER ?? '',
  secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : Number(process.env.SMTP_PORT) === 465,
  // SMTP_PASS is accepted as well as SMTP_PASSWORD (both spellings are common in .env files).
  password: process.env.SMTP_PASSWORD || process.env.SMTP_PASS || '',
  // Gmail and most providers reject or rewrite a From address that isn't the
  // authenticated account, so default to SMTP_USER.
  fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '',
  fromName: process.env.SMTP_FROM_NAME || 'Balaji Diyo Tours & Travels',
  adminEmail: process.env.BOOKING_ADMIN_EMAIL ?? '',
  enquiryAdminEmails: process.env.ENQUIRY_ADMIN_EMAILS || process.env.BOOKING_ADMIN_EMAIL || '',
};

export const isMailConfigured = Boolean(mailConfig.host && mailConfig.user && mailConfig.password);

/** BOOKING_ADMIN_EMAIL as a list: who gets staff emails whose recipients aren't set in the admin panel. */
export const fallbackAdminRecipients = mailConfig.adminEmail.split(',').map((e) => e.trim()).filter(Boolean);
