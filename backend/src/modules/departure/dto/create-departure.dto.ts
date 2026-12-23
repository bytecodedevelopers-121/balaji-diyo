import { z } from 'zod';

// Seats on sale to B2B partners. Omitted or null = capacity not tracked (partners see no seat count).
const totalSeats = z.number().int().min(0).max(100_000).nullable().optional();

export const CreateDepartureDto = z.object({
  packageId: z.string().min(1),
  departureDate: z.coerce.date(),
  departureCost: z.number().min(0),
  departureNote: z.string().max(255).optional(),
  departureStatus: z.string().min(1).max(20),
  isLastMinute: z.boolean().optional(),
  totalSeats,
});

export type CreateDepartureDtoType = z.infer<typeof CreateDepartureDto>;

export const CreateDeparturesBulkDto = z.object({
  packageId: z.string().min(1),
  departures: z
    .array(
      z.object({
        departureDate: z.coerce.date(),
        departureCost: z.number().min(0),
        departureNote: z.string().max(255).optional(),
        departureStatus: z.string().min(1).max(20),
        isLastMinute: z.boolean().optional(),
        totalSeats,
      }),
    )
    .max(100),
});

export type CreateDeparturesBulkDtoType = z.infer<typeof CreateDeparturesBulkDto>;
