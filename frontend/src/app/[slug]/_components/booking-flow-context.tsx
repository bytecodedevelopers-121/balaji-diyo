"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { PackageDetail } from "../data";
import { TripEnquiryModal } from "./TripEnquiryModal";

interface BookingFlowContextValue {
  /** Opens the "Trip Enquiry" pop-up form with this package attached. */
  openEnquiry: () => void;
}

const BookingFlowContext = createContext<BookingFlowContextValue | null>(null);

export function useBookingFlow(): BookingFlowContextValue {
  const ctx = useContext(BookingFlowContext);
  if (!ctx) {
    throw new Error("useBookingFlow must be used within a BookingFlowProvider");
  }
  return ctx;
}

/**
 * Owns the "Enquire Now" modal's open/closed state so every trigger on
 * the package detail page (sidebar, mobile bar, departure rows) opens
 * the same instance, always attached to this page's package. The public
 * site takes enquiries only — there is no direct booking or pricing here.
 */
export function BookingFlowProvider({ trip, children }: { trip: PackageDetail; children: ReactNode }) {
  const [isEnquiryOpen, setIsEnquiryOpen] = useState(false);

  const openEnquiry = useCallback(() => setIsEnquiryOpen(true), []);
  const closeEnquiry = useCallback(() => setIsEnquiryOpen(false), []);

  const contextValue = useMemo(() => ({ openEnquiry }), [openEnquiry]);

  return (
    <BookingFlowContext.Provider value={contextValue}>
      {children}
      {isEnquiryOpen ? (
        <TripEnquiryModal
          trip={trip}
          onClose={closeEnquiry}
        />
      ) : null}
    </BookingFlowContext.Provider>
  );
}
