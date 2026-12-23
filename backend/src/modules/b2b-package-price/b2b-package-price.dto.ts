import { z } from 'zod';
import { moneyInput } from '../b2b-common/b2b-inputs';

export const PartnerParamsDto = z.object({ id: z.string().min(1).max(64) });

// priceUsd: the agency's NET per-person price in USD; null clears it. NPR / INR are derived at the live NRB rate.
export const SavePackagePricesDto = z.object({
  prices: z
    .array(z.object({ packageId: z.string().min(1).max(64), priceUsd: moneyInput.nullable() }))
    .min(1)
    .max(300),
});
export type SavePackagePricesDtoType = z.infer<typeof SavePackagePricesDto>;

export const PackageParamsDto = z.object({ packageId: z.string().min(1).max(64) });

// The same per-agency USD prices, edited from the package side: one row per agency.
export const SavePackageAgentPricesDto = z.object({
  prices: z
    .array(z.object({ partnerId: z.string().min(1).max(64), priceUsd: moneyInput.nullable() }))
    .min(1)
    .max(300),
});
export type SavePackageAgentPricesDtoType = z.infer<typeof SavePackageAgentPricesDto>;
