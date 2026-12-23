import { z } from 'zod';
import { Dec } from './b2b-money';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD that is a real calendar date. */
export const dayString = z
  .string()
  .regex(DAY, 'Use YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'Invalid calendar date');

/** Date input: YYYY-MM-DD (UTC midnight) or a full ISO timestamp. */
export const dateInput = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date')
  .transform((s) => new Date(DAY.test(s) ? `${s}T00:00:00.000Z` : s));

/** Money as number or string, max 2 decimals, never negative; becomes an exact Decimal. */
export const moneyInput = z
  .union([z.number(), z.string()])
  .transform((v) => String(v).trim())
  .refine((s) => /^\d{1,10}(\.\d{1,2})?$/.test(s), 'Must be a non-negative amount with at most 2 decimals')
  .transform((s) => new Dec(s));
