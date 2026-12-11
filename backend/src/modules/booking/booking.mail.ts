import type { BookingRepository } from './booking.repository';
import { EMAIL_LOGO_CID, emailLogoDataUri, formatEmailDate, renderEmail } from '../../lib/email-template';

type BookingWithRelations = Awaited<ReturnType<BookingRepository['create']>>;

export interface EmailContent {
  subject: string;
  html: string;
}

function packageTitle(booking: BookingWithRelations): string {
  return booking.package?.title ?? 'Custom Booking';
}

/** Customer-facing "<package title>-<number>" reference. Only the number is stored; the title is
 *  read live off the `package` relation, so a later package rename is reflected automatically. */
function bookingCode(booking: BookingWithRelations): string {
  return `${packageTitle(booking)}-${booking.bookingNumber}`;
}

function paymentOptionLabel(booking: BookingWithRelations): string {
  const pct = booking.payablePercentage;
  if (booking.paymentOptions === 'deposit') return pct ? `Deposit (${pct}%)` : 'Deposit';
  if (booking.paymentOptions === 'full') return 'Full payment';
  return booking.paymentOptions;
}

/** Sent to the customer as soon as the booking is submitted (templates/emails/booking-confirmation.pug). */
export function bookingConfirmationEmail(booking: BookingWithRelations): EmailContent {
  const subject = `Booking Received — ${packageTitle(booking)}`;
  const html = renderEmail('booking-confirmation', {
    subject,
    preheader: `Your booking code is ${bookingCode(booking)}`,
    booking,
    tripTitle: packageTitle(booking),
    bookingCode: bookingCode(booking),
    startDate: formatEmailDate(booking.startDate),
    endDate: formatEmailDate(booking.endDate),
    phone: booking.mobileNumber ? `${booking.countryCode} ${booking.mobileNumber}` : null,
    totalPrice: `USD ${Number(booking.totalPrice).toLocaleString('en-US')}`,
    paymentOption: paymentOptionLabel(booking),
  });
  return { subject, html };
}

/** The admin alert is the same email as the customer's (client request 2026-10-27:
 *  "admin mail and user mail should be same"), with its own subject. */
export function bookingAdminAlertEmail(booking: BookingWithRelations): EmailContent {
  const { html } = bookingConfirmationEmail(booking);
  return { subject: `New Booking — ${bookingCode(booking)} (${booking.fullName})`, html };
}

const usd = (value: unknown): string =>
  `USD ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "INV-1444" — derived from the booking number (one invoice per booking), so nothing extra is stored. */
export function invoiceNumber(booking: BookingWithRelations): string {
  return `INV-${booking.bookingNumber}`;
}

function invoiceLocals(booking: BookingWithRelations, subject: string) {
  const invoice = booking.invoice;
  if (!invoice) throw new Error('invoiceLocals: booking has no invoice');
  const total = Number(booking.totalPrice);
  const amount = Number(invoice.invoiceAmount);
  const pct = invoice.invoicePayType === 'deposit' ? booking.payablePercentage : null;
  const payType = invoice.invoicePayType === 'deposit'
    ? `Deposit${pct ? ` (${pct}%)` : ''}`
    : invoice.invoicePayType === 'full' ? 'Full payment' : invoice.invoicePayType;
  const paidInvoice = invoice.invoiceStatus === 1;
  // What the customer has actually paid: the invoice amount once staff mark it Paid, otherwise the
  // confirmed online (Himalayan Bank) payments for this booking. Payment.totalAmount is the USD amount charged.
  const gatewayPaid = booking.payments
    .filter((p) => p.status === 'SUCCESS')
    .reduce((sum, p) => sum + Number(p.totalAmount), 0);
  const paid = Math.min(paidInvoice ? amount : gatewayPaid, total);
  const unpaid = Math.max(total - paid, 0);
  return {
    subject,
    booking,
    invoice,
    invoiceNo: invoiceNumber(booking),
    invoiceDate: formatEmailDate(invoice.createdAt),
    bookingCode: bookingCode(booking),
    tripTitle: packageTitle(booking),
    startDate: formatEmailDate(booking.startDate),
    endDate: formatEmailDate(booking.endDate),
    phone: booking.mobileNumber ? `${booking.countryCode} ${booking.mobileNumber}` : null,
    paid: paidInvoice,
    fullyPaid: unpaid < 0.005,
    payType,
    totalPrice: usd(total),
    invoiceAmount: usd(amount),
    depositLabel: pct ? `Deposit required (${pct}%)` : null,
    depositAmount: pct ? usd((total * pct) / 100) : null,
    amountPaid: usd(paid),
    unpaidAmount: usd(unpaid),
    // "Due on this invoice": only while pending, not yet covered by payments, and different from the whole balance.
    dueNow: !paidInvoice && paid + 0.005 < amount && Math.abs(amount - unpaid) > 0.005 ? usd(amount - paid) : null,
  };
}

/** Invoice email to the customer (templates/emails/invoice.pug, logo attached inline). */
export function invoiceEmail(booking: BookingWithRelations): EmailContent {
  const subject = `Invoice ${invoiceNumber(booking)} — ${packageTitle(booking)}`;
  const html = renderEmail('invoice', { ...invoiceLocals(booking, subject), logoSrc: `cid:${EMAIL_LOGO_CID}`, forPrint: false });
  return { subject, html };
}

/** The same invoice as a standalone A4 page for the admin's "Print invoice" (logo embedded, opens the print dialog). */
export function invoiceDocument(booking: BookingWithRelations): string {
  const subject = `Invoice ${invoiceNumber(booking)} — ${booking.fullName}`;
  return renderEmail('invoice', { ...invoiceLocals(booking, subject), logoSrc: emailLogoDataUri(), forPrint: true });
}
