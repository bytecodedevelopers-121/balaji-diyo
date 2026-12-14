import { useQuery } from "@tanstack/react-query";
import { bookingService } from "@/services/booking.service";
import { contactService } from "@/services/contact.service";
import { departureService } from "@/services/departure.service";
import { packageService } from "@/services/package.service";
import { b2bAdminBookingService } from "@/services/b2b.service";

/** Each dashboard panel loads only when the signed-in user may read that data. */
export const useDashboardPackages = (enabled: boolean) =>
  useQuery({ queryKey: ["dashboard", "packages"], queryFn: () => packageService.getAll({ page: 1, perPage: 1 }), enabled });

export const useDashboardBookings = (enabled: boolean) =>
  useQuery({ queryKey: ["dashboard", "bookings"], queryFn: () => bookingService.getAll({ page: 1, perPage: 5 }), enabled });

export const useDashboardUnreadContacts = (enabled: boolean) =>
  useQuery({ queryKey: ["dashboard", "contacts-unread"], queryFn: () => contactService.getAll({ page: 1, perPage: 5, isRead: false }), enabled });

export const useDashboardUpcomingDepartures = (enabled: boolean) =>
  useQuery({ queryKey: ["dashboard", "departures-upcoming"], queryFn: () => departureService.getAll({ page: 1, perPage: 5, upcoming: true }), enabled });

export const useDashboardPendingB2B = (enabled: boolean) =>
  useQuery({ queryKey: ["dashboard", "b2b-pending"], queryFn: () => b2bAdminBookingService.list({ page: 1, perPage: 1, status: "PENDING_APPROVAL" }), enabled });
