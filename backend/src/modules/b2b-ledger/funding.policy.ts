import { ApiError } from '../../common/exceptions/api-error';
import type { Dec } from '../b2b-common/b2b-money';
import type { FundingMethod, LockedPartner } from './ledger.types';

/** Checks the wallet can cover a charge. Throws 402 when it can't. Nothing is mutated here. */
export const assertWalletCovers = (partner: LockedPartner, amount: Dec): void => {
  if (partner.walletBalance.lt(amount)) throw new ApiError(402, 'Insufficient wallet balance');
};

export const paymentOptionsCode = (method: FundingMethod): string => (method === 'TRANSFER' ? 'B2B_TRANSFER' : 'B2B_WALLET');

export const fundingFromCode = (code: string | null | undefined): FundingMethod => (code === 'B2B_TRANSFER' ? 'TRANSFER' : 'WALLET');
