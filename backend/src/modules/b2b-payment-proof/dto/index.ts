import { z } from 'zod';
import { moneyInput } from '../../b2b-common/b2b-inputs';

export const PAYMENT_METHODS = ['BANK_TRANSFER', 'UPI', 'IME_REMITTANCE', 'ESEWA', 'KHALTI', 'FONEPAY', 'OTHER'] as const;
export const MAX_PROOF_AMOUNT = 1_000_000;

// multipart/form-data: every value arrives as a string.
export const SubmitProofDto = z.object({
  method: z.enum(PAYMENT_METHODS),
  referenceNo: z.string().trim().min(4, 'Enter the transaction / reference number').max(100),
  amount: moneyInput.refine((d) => d.gt(0), 'Amount must be greater than zero').refine((d) => d.lte(MAX_PROOF_AMOUNT), `Maximum is ${MAX_PROOF_AMOUNT.toLocaleString('en-US')}`),
  transferredAt: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? new Date(v) : undefined))
    .refine((d) => d === undefined || (!Number.isNaN(d.getTime()) && d.getTime() <= Date.now() + 24 * 3600_000), 'Transfer date is invalid or in the future'),
  note: z.string().trim().max(500).optional().transform((v) => v || undefined),
  // Pays this booking directly instead of topping up the wallet.
  bookingId: z.string().trim().max(64).optional().transform((v) => v || undefined),
});
export type SubmitProofDtoType = z.infer<typeof SubmitProofDto>;

export const ProofListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  q: z.string().trim().max(100).optional(),
  partnerId: z.string().max(64).optional(),
});
export type ProofListQueryDtoType = z.infer<typeof ProofListQueryDto>;

export const ProofParamsDto = z.object({ id: z.string().min(1).max(64) });

export const ApproveProofDto = z.object({
  // Omit to confirm the full claimed amount; send less when only part of it arrived.
  receivedAmount: moneyInput.refine((d) => d.gt(0), 'Amount must be greater than zero').optional(),
  note: z.string().trim().max(500).optional(),
});
export type ApproveProofDtoType = z.infer<typeof ApproveProofDto>;

export const RejectProofDto = z.object({ reason: z.string().trim().min(3, 'Give the agent a reason').max(500) });
export type RejectProofDtoType = z.infer<typeof RejectProofDto>;
