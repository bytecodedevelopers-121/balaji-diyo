import type { PaymentRepository } from './payment.repository';
import { renderEmail } from '../../lib/email-template';

type PaymentWithRelations = Awaited<ReturnType<PaymentRepository['create']>>;

export interface EmailContent {
  subject: string;
  html: string;
}

/** "USD 208" for USD rows; "USD 208 (NPR 31,764 charged at 152.66)" once NPR-charged. */
function amountLabel(payment: PaymentWithRelations): string {
  const usd = `USD ${payment.totalAmount}`;
  if (payment.currency === 'USD' || payment.chargedAmount == null) return usd;
  const npr = Number(payment.chargedAmount).toLocaleString('en-US');
  return `${usd} (${payment.currency} ${npr} charged at ${payment.exchangeRate})`;
}

function packageTitle(payment: PaymentWithRelations): string {
  return payment.package?.title ?? payment.customTitle ?? 'Custom Package';
}

function bookingCode(payment: PaymentWithRelations): string | null {
  return payment.booking ? `${packageTitle(payment)}-${payment.booking.bookingNumber}` : null;
}

function paymentKind(payment: PaymentWithRelations): string {
  if (payment.percentage == null || payment.percentage >= 100) return 'full payment';
  return `${payment.percentage}% deposit`;
}

function locals(payment: PaymentWithRelations, subject: string) {
  return {
    subject,
    customerName: payment.customerName ?? 'Traveller',
    customerEmail: payment.customerEmail,
    tripTitle: packageTitle(payment),
    amount: amountLabel(payment),
    reference: payment.gatewayReference,
    bookingCode: bookingCode(payment),
    paymentKind: paymentKind(payment),
  };
}

/** Sent when a standalone /online-payment is handed to PACO's hosted page — money hasn't moved yet. */
export function paymentRequestCustomerEmail(payment: PaymentWithRelations): EmailContent {
  const subject = `Payment Request Received — ${packageTitle(payment)}`;
  return { subject, html: renderEmail('payment-request', locals(payment, subject)) };
}

/** Sent to the customer once PACO's signed notification confirms the payment. */
export function paymentSuccessCustomerEmail(payment: PaymentWithRelations): EmailContent {
  const subject = `Payment Successful — ${packageTitle(payment)}`;
  return { subject, html: renderEmail('payment-success', locals(payment, subject)) };
}

/** Sent to BOOKING_ADMIN_EMAIL alongside the customer one, same trigger. */
export function paymentSuccessAdminEmail(payment: PaymentWithRelations): EmailContent {
  const subject = `Payment Received — ${packageTitle(payment)} (${payment.customerName ?? 'customer'})`;
  return { subject, html: renderEmail('payment-success-admin', locals(payment, subject)) };
}
