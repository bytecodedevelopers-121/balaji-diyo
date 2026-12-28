import { z } from 'zod';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 366;

const parseBound = (s: string, end: boolean): Date | null => {
  if (Number.isNaN(Date.parse(s))) return null;
  const d = new Date(DAY.test(s) ? `${s}T00:00:00.000Z` : s);
  // A date-only upper bound means "through the end of that day".
  return end && DAY.test(s) ? new Date(d.getTime() + DAY_MS - 1) : d;
};

/** from/to (YYYY-MM-DD or ISO). Defaults to the last 30 days; capped at 366 days. */
export const PeriodDto = z
  .object({ from: z.string().optional(), to: z.string().optional() })
  .transform((v, ctx) => {
    const to = v.to ? parseBound(v.to, true) : new Date();
    const from = v.from ? parseBound(v.from, false) : to ? new Date(to.getTime() - 30 * DAY_MS) : null;
    if (!from || !to) { ctx.addIssue({ code: 'custom', message: 'Invalid date' }); return z.NEVER; }
    if (from.getTime() > to.getTime()) { ctx.addIssue({ code: 'custom', message: 'from must be on or before to' }); return z.NEVER; }
    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) { ctx.addIssue({ code: 'custom', message: `Range cannot exceed ${MAX_RANGE_DAYS} days` }); return z.NEVER; }
    return { from, to };
  });
export type Period = z.output<typeof PeriodDto>;

export const AdminSettlementsQueryDto = z
  .object({
    from: z.string().optional(),
    to: z.string().optional(),
    partnerId: z.string().min(1).max(64).optional(),
    page: z.coerce.number().int().min(1).default(1),
    perPage: z.coerce.number().int().min(1).max(100).default(15),
  });

export const PartnerParamsDto = z.object({ id: z.string().min(1).max(64) });
