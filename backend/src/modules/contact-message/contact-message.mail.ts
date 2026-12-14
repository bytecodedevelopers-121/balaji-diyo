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
export function enquiryAdminAlertEmail(message: ContactMessage & { packageTitle?: string | null }): EmailContent {
  const html = `
    <body style="font-family: Verdana, sans-serif; font-size:12pt;">
      <br/>
      <h2 style="color:#44546a; font-size:12pt;">NEW ENQUIRY</h2>
      <hr/>
      <p>
        <strong>Type:</strong> ${message.type}<br/>
        <strong>Name:</strong> ${message.name}<br/>
        <strong>Email:</strong> ${message.email}<br/>
        <strong>Phone:</strong> ${message.phone ?? ''}<br/>
        ${message.packageId ? `<strong>Package:</strong> ${message.packageTitle ? `${message.packageTitle} (${message.packageId})` : message.packageId}<br/>` : ''}
        ${message.numberOfTraveller != null ? `<strong>Number of Traveller:</strong> ${message.numberOfTraveller}<br/>` : ''}
        <strong>Page:</strong> ${message.url}<br/>
        ${message.ipAddress ? `<strong>IP Address:</strong> ${message.ipAddress}<br/>` : ''}
        ${message.country ? `<strong>Country:</strong> ${message.country}<br/>` : ''}
        ${message.countryCode ? `<strong>Country Code:</strong> ${message.countryCode}<br/>` : ''}
      </p>
      <h2 style="color:#44546a; font-size:12pt;">Message</h2>
      <hr/>
      <p>${message.message}</p>
      <p>Please respond to this enquiry.</p>
    </body>
  `;

  return { subject: `New Enquiry — ${message.name}`, html };
}
