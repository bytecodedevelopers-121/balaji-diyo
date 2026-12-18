"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { PackageDetail } from "../data";
import { TripEnquiryModal } from "./TripEnquiryModal";

/** What the visitor already chose on the page (Start Booking card), carried into the enquiry form. */
export interface EnquiryPrefill {
  travellers?: number;
  /** Read-only lines shown at the top of the form (dates, price) and added to the message. */
  details?: { label: string; value: string }[];
}

interface BookingFlowContextValue {
  /** Same, with the visitor's choices (travellers, dates, price) filled into the form. */
  openEnquiryWith: (prefill: EnquiryPrefill) => void;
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
  const [prefill, setPrefill] = useState<EnquiryPrefill>({});

  const openEnquiry = useCallback(() => {
    setPrefill({});
    setIsEnquiryOpen(true);
  }, []);
  const openEnquiryWith = useCallback((next: EnquiryPrefill) => {
    setPrefill(next);
    setIsEnquiryOpen(true);
  }, []);
  const closeEnquiry = useCallback(() => setIsEnquiryOpen(false), []);

  const contextValue = useMemo(() => ({ openEnquiry, openEnquiryWith }), [openEnquiry, openEnquiryWith]);

  return (
    <BookingFlowContext.Provider value={contextValue}>
      {children}
      {isEnquiryOpen ? (
        <TripEnquiryModal
          trip={trip}
          prefill={prefill}
          onClose={closeEnquiry}
        />
      ) : null}
    </BookingFlowContext.Provider>
  );
}
