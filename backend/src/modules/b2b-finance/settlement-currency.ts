import type { B2BPartnerStatus } from '@prisma/client';
import { ApiError } from '../../common/exceptions/api-error';
import { BASE_CATALOG_CURRENCY } from '../b2b-common/b2b-money';

/** Partner state as read under `SELECT … FOR UPDATE`. */
export interface LockedPartner {
  id: string;
  status: B2BPartnerStatus;
  currency: string;
}

/**
 * Each agency books and pays in ONE currency. Money in any other currency is refused: there is no FX conversion.
 * `currency` null = a legacy row from before currencies were recorded (USD only).
 */
export const assertSettlesIn = (partner: { currency: string }, currency: string | null | undefined, what: string): void => {
  const c = currency ?? BASE_CATALOG_CURRENCY;
  if (c !== partner.currency) {
    throw new ApiError(409, `${what} is in ${c}, but this agency settles in ${partner.currency}. Contact us to sort out the currency.`);
  }
};
