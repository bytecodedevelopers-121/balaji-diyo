import type { ContactMessage } from '@prisma/client';
import { renderEmail } from '../../lib/email-template';

export interface EmailContent {
  subject: string;
  html: string;
}

/**
 * Internal ops alert for a new enquiry (every enquiry/contact form on the site posts to this
 * module — see `mailConfig.enquiryAdminEmails`). IP/country rows are skipped when the
 * server-side geolocation lookup didn't resolve.
 */
export function enquiryAdminAlertEmail(message: ContactMessage): EmailContent {
  const subject = `New Enquiry — ${message.name}`;
  return { subject, html: renderEmail('enquiry-admin-alert', { subject, message }) };
}
