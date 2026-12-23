import { z } from 'zod';
import { moneyInput } from '../../b2b-common/b2b-inputs';

const positiveMoney = moneyInput.refine((d) => d.gt(0), 'Amount must be greater than zero');

export const TopUpInitiateDto = z.object({
  amount: positiveMoney.refine((d) => d.lte(1_000_000), 'Maximum single top-up is 1,000,000'),
  currency: z.enum(['USD', 'NPR']).optional(), // gateway charge currency; the wallet is always credited in USD
});
export type TopUpInitiateDtoType = z.infer<typeof TopUpInitiateDto>;

export const LedgerQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  entryType: z.enum(['WALLET_TOPUP', 'BOOKING_DEBIT', 'REFUND_CREDIT', 'COMMISSION_CREDIT', 'ADJUSTMENT']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type LedgerQueryDtoType = z.infer<typeof LedgerQueryDto>;

export const LedgerAdjustmentDto = z.object({
  kind: z.literal('ADJUSTMENT'),
  direction: z.enum(['DEBIT', 'CREDIT']),
  amount: positiveMoney,
  description: z.string().trim().min(3).max(500),
});
export type LedgerAdjustmentDtoType = z.infer<typeof LedgerAdjustmentDto>;

export const PartnerIdParamsDto = z.object({ id: z.string().min(1).max(64) });

// ── Internal wallet console (all agencies) ───────────────────────────────────

const LEDGER_ENTRY_TYPES = ['WALLET_TOPUP', 'BOOKING_DEBIT', 'REFUND_CREDIT', 'COMMISSION_CREDIT', 'ADJUSTMENT'] as const;
const currencyCode = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code');
const searchText = z.string().trim().max(100).optional().transform((v) => v || undefined);

export const WalletListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  q: searchText,
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  currency: currencyCode.optional(),
  balance: z.enum(['positive', 'zero', 'negative']).optional(),
  sort: z.enum(['balance_desc', 'balance_asc', 'name', 'recent']).default('balance_desc'),
});
export type WalletListQueryDtoType = z.infer<typeof WalletListQueryDto>;

export const GlobalLedgerQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  q: searchText,
  partnerId: z.string().min(1).max(64).optional(),
  entryType: z.enum(LEDGER_ENTRY_TYPES).optional(),
  direction: z.enum(['DEBIT', 'CREDIT']).optional(),
  currency: currencyCode.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type GlobalLedgerQueryDtoType = z.infer<typeof GlobalLedgerQueryDto>;
