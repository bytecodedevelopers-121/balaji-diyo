import { whatsappConfig } from '../../config/whatsapp';

/**
 * The staff alerts. Their wording lives in templates approved by Meta (copy it from deploy/README.md); here are only the
 * values for {{1}}, {{2}}… in order, so changing a list needs a new approved template. Never add traveller details.
 */
export interface StaffAlert {
  template: string;
  bodyParams: string[];
  /** Completes the link behind the template's button. */
  buttonParam: string;
  relatedId: string;
}

export const bookingAlert = (a: {
  bookingId: string; bookingRef: string; agencyName: string; packageName: string; startDate: string; travellerCount: string; totalPrice: string;
}): StaffAlert => ({
  template: whatsappConfig.bookingTemplate,
  bodyParams: [a.bookingRef, a.agencyName, a.packageName, a.startDate, a.travellerCount, a.totalPrice],
  buttonParam: a.bookingId,
  relatedId: a.bookingId,
});

const METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: 'Bank transfer', IME_REMITTANCE: 'IME / IndoNepal remittance', ESEWA: 'eSewa', KHALTI: 'Khalti', FONEPAY: 'Fonepay', OTHER: 'Other',
};

export const paymentAlert = (a: {
  proofId: string; agencyName: string; bookingRef: string; amountSent: string; method: string; bookingTotal: string;
}): StaffAlert => ({
  template: whatsappConfig.paymentTemplate,
  bodyParams: [a.agencyName, a.bookingRef, a.amountSent, METHOD_LABELS[a.method] ?? a.method, a.bookingTotal],
  buttonParam: a.proofId,
  relatedId: a.proofId,
});
