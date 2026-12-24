export interface Departure {
  id: string;
  packageId: string;
  departureDate: string;
  /** Decimal — serialized as a numeric string over the API. */
  departureCost: string | number;
  departureNote: string | null;
  departureStatus: string;
  isLastMinute: boolean;
  /** Seat inventory (B2B). totalSeats null = capacity not tracked. */
  totalSeats?: number | null;
  bookedSeats?: number;
  cutoffHours?: number;
  /** Joined trip (title only) — included by the backend's departureInclude. */
  package?: { title: string };
  createdAt: string;
  updatedAt: string;
}

export interface CreateDepartureDto {
  packageId: string;
  departureDate: string;
  departureCost: number;
  departureNote?: string;
  departureStatus: string;
  isLastMinute?: boolean;
  totalSeats?: number | null;
}

export interface DepartureRowInput {
  departureDate: string;
  departureCost: number;
  departureNote?: string;
  departureStatus: string;
  isLastMinute?: boolean;
  totalSeats?: number | null;
}

export interface CreateDeparturesBulkDto {
  packageId: string;
  departures: DepartureRowInput[];
}

export interface UpdateDepartureDto {
  departureDate?: string;
  departureCost?: number;
  departureNote?: string;
  departureStatus?: string;
  isLastMinute?: boolean;
}
