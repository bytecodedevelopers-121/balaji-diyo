import type { BookingStatus } from "../types";

/** Statuses in which an agency can still change or cancel a departure booking (mirrors the backend rules). */
export const OPEN_BOOKING_STATUSES: BookingStatus[] = ["PENDING_APPROVAL", "CHANGES_REQUESTED", "PENDING_PAYMENT", "CONFIRMED", "AMENDMENT_REQUESTED"];
export const isOpenBooking = (s: BookingStatus): boolean => OPEN_BOOKING_STATUSES.includes(s);
