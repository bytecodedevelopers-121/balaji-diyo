import type { B2BPartnerStatus, LedgerDirection, LedgerEntryType } from '@prisma/client';
import type { Dec } from '../b2b-common/b2b-money';

/** Partner financial state as read under `SELECT … FOR UPDATE`. */
export interface LockedPartner {
  id: string;
  status: B2BPartnerStatus;
  currency: string;
  walletBalance: Dec;
}

export interface PostEntryInput {
  direction: LedgerDirection;
  entryType: LedgerEntryType;
  amount: Dec;
  referenceType?: 'BOOKING' | 'BOOKING_PAYMENT' | 'PAYMENT' | 'PAYMENT_PROOF' | 'CUSTOM_BOOKING' | 'INVOICE' | 'AMENDMENT' | 'SETTLEMENT';
  referenceId?: string;
  description?: string;
  createdById?: string;
}

/** How a booking is paid. TRANSFER = advance + balance by bank transfer/receipts (and/or wallet later); WALLET charges the full price now. */
export type FundingMethod = 'WALLET' | 'TRANSFER';

export interface PostResult {
  partner: LockedPartner;
  entryId: string | null; // null when an idempotent replay found an existing entry
  replayed: boolean;
}
