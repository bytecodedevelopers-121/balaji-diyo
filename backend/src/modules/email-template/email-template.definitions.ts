/** The emails staff can edit: what each one is for, the placeholders it may use, and its built-in wording. */
export interface EmailVariable {
  name: string;
  label: string;
  /** Shown in previews and test emails. */
  sample: string;
}

export interface EmailContent {
  subject: string;
  heading: string;
  bodyHtml: string;
  buttonLabel: string;
}

export interface EmailTemplateDefinition {
  key: string;
  name: string;
  description: string;
  variables: readonly EmailVariable[];
  /** The variable that holds the button's link. */
  buttonVariable: string;
  defaults: EmailContent;
}

export const BOOKING_SUBMITTED_KEY = 'b2b.booking_submitted';

const row = (label: string, value: string) => `<tr><td><p>${label}</p></td><td><p><strong>${value}</strong></p></td></tr>`;

const bookingSubmitted = {
  key: BOOKING_SUBMITTED_KEY,
  name: 'B2B booking awaiting approval',
  description: 'Sent to staff when an agency submits a booking or custom request, or resubmits one after changes.',
  variables: [
    { name: 'submissionType', label: 'Submission type', sample: 'New booking' },
    { name: 'bookingRef', label: 'Booking reference', sample: 'BA-1450' },
    { name: 'agencyName', label: 'Agency name', sample: 'Himal Travels Pvt. Ltd.' },
    { name: 'submittedBy', label: 'Submitted by', sample: 'Asha Rai' },
    { name: 'packageName', label: 'Package', sample: 'Kailash Mansarovar Yatra' },
    { name: 'startDate', label: 'Start date', sample: '24 August 2027' },
    { name: 'travellerCount', label: 'Number of travellers', sample: '4' },
    { name: 'totalPrice', label: 'Total price', sample: 'USD 4,800.00' },
    { name: 'agencyMessage', label: 'Message from the agency', sample: 'Two travellers need vegetarian meals.' },
    { name: 'reviewUrl', label: 'Link to the booking', sample: 'https://admin.example.com/b2b/bookings/sample' },
  ],
  buttonVariable: 'reviewUrl',
  defaults: {
    subject: '{{submissionType}} awaiting approval: {{bookingRef}} from {{agencyName}}',
    heading: 'A booking needs your approval',
    bodyHtml:
      '<p>{{agencyName}} has submitted a booking. Please review it and approve it, ask for changes or reject it.</p>' +
      '<table><tbody>' +
      row('Type', '{{submissionType}}') +
      row('Booking', '{{bookingRef}}') +
      row('Submitted by', '{{submittedBy}}') +
      row('Package', '{{packageName}}') +
      row('Start date', '{{startDate}}') +
      row('Travellers', '{{travellerCount}}') +
      row('Total price', '{{totalPrice}}') +
      row('Message', '{{agencyMessage}}') +
      '</tbody></table>',
    buttonLabel: 'Review booking',
  },
} as const satisfies EmailTemplateDefinition;

/** Every value the email needs; a caller that forgets one doesn't compile. */
export type BookingSubmittedVariables = Record<(typeof bookingSubmitted.variables)[number]['name'], string>;

export const EMAIL_TEMPLATES: readonly EmailTemplateDefinition[] = [bookingSubmitted];

export const findDefinition = (key: string): EmailTemplateDefinition | undefined => EMAIL_TEMPLATES.find((d) => d.key === key);

export const sampleVariables = (d: EmailTemplateDefinition): Record<string, string> =>
  Object.fromEntries(d.variables.map((v) => [v.name, v.sample]));
