import { z } from 'zod';
import { moneyInput } from '../b2b-common/b2b-inputs';

export const PRICE_CURRENCIES = ['NPR', 'INR', 'USD'] as const;

export const PartnerParamsDto = z.object({ id: z.string().min(1).max(64) });

// price: null clears that package+currency price for this agency.
export const SavePackagePricesDto = z.object({
  prices: z
    .array(z.object({ packageId: z.string().min(1).max(64), currency: z.enum(PRICE_CURRENCIES), price: moneyInput.nullable() }))
    .min(1)
    .max(300),
});
export type SavePackagePricesDtoType = z.infer<typeof SavePackagePricesDto>;
