"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Tag, Users } from "lucide-react";
import { setTawkVisible } from "@/components/analytics/TawkChat";
import type { PackageDetail } from "../data";
import { useBookingFlow } from "./booking-flow-context";
import { StartBookingCard } from "./StartBookingCard";

/**
 * Sticky enquiry sidebar: an "Enquire Now" action (opens the enquiry form
 * with this package attached), the group-cost note and quick links. The
 * public site shows no prices and takes no direct bookings.
 *
 * Below `md` the card scrolls away inline with the page, so `<MobileBookingBar>`
 * renders a second, viewport-fixed Enquire Now bar that stays reachable;
 * `PackageDetailView` pads the page bottom so it doesn't cover the last
 * section. Tawk chat is hidden on mobile here (see the effect below).
 */
export function BookingSidebar({ trip }: { trip: PackageDetail }) {
  const [stickyTop, setStickyTop] = useState(60); // ~ old `md:top-15` fallback before the first measurement
  const { openEnquiry } = useBookingFlow();

  // Same overlap problem as TabNav (see its own comment): a fixed
  // `top` offset here was tuned for the header alone, so once the tab
  // nav also reappears below the header on an upward scroll, this
  // card's sticky position starts underneath both of them. Stick just
  // below the tab nav's actual rendered position (with a little
  // breathing room) instead of a fixed guess, so it tracks whatever
  // the header + tab nav are doing.
  useEffect(() => {
    const tabNav = document.getElementById("trip-tab-nav");
    const header = document.getElementById("site-header");
    if (!tabNav) return;

    function syncStickyTop() {
      setStickyTop(Math.max(0, tabNav!.getBoundingClientRect().bottom) + 16);
    }

    syncStickyTop();
    window.addEventListener("scroll", syncStickyTop, { passive: true });
    window.addEventListener("resize", syncStickyTop);
    header?.addEventListener("transitionend", syncStickyTop);
    return () => {
      window.removeEventListener("scroll", syncStickyTop);
      window.removeEventListener("resize", syncStickyTop);
      header?.removeEventListener("transitionend", syncStickyTop);
    };
  }, []);

  // Tawk's floating launcher sits in the same bottom corner
  // `MobileBookingBar` occupies on mobile (its `yOffset` in
  // `TawkChat.tsx` only clears the bar's height, not its buttons), and
  // this page already surfaces its own Trip Enquiry contact path — so
  // hide the chat bubble on mobile specifically here, restoring it on
  // unmount/at `md` and up where the bar itself isn't rendered.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setTawkVisible(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      setTawkVisible(true);
    };
  }, []);

  return (
    <>
      <MobileBookingBar onEnquiry={openEnquiry} />
      <aside
        style={{ top: stickyTop, ["--aside-max" as string]: `calc(100vh - ${stickyTop + 16}px)` }}
        // Taller than the screen (several group prices + the booking card): scroll inside the sidebar instead of being cut off.
        className="md:sticky md:max-h-[var(--aside-max)] md:overflow-y-auto md:overscroll-contain md:pr-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#e3c9a0] [&::-webkit-scrollbar]:w-1.5"
      >
        {trip.showPrice && trip.priceFrom > 0 ? (
          <div className="mt-4 rounded-sm bg-[#f4f4f2] p-4">
            <p className="flex items-center gap-2 text-[13px] font-medium tracking-wide text-brand-neutral-700 uppercase">
              <Tag aria-hidden="true" className="size-4 text-primary-500" strokeWidth={1.75} />
              Price per person
            </p>
            <p className="mt-1 text-[30px] leading-none font-semibold text-primary-500">${(trip.priceRows?.[0]?.price ?? trip.priceFrom).toLocaleString("en-US")}</p>
            {trip.priceRows && trip.priceRows.length > 0 ? (
              <ul className="mt-3 border-t border-[#d9d9d6]">
                {trip.priceRows.map((row) => (
                  <li key={row.groupSize} className="flex flex-wrap items-center justify-between gap-x-3 border-b border-[#d9d9d6] py-1.5 text-[14px] text-brand-neutral-800">
                    <span className="flex items-center gap-2.5">
                      <Users aria-hidden="true" className="size-4 text-primary-500" strokeWidth={1.75} />
                      {row.groupSize}
                    </span>
                    <span className="flex flex-wrap items-baseline gap-1.5 font-semibold text-primary-500">
                      ${row.price.toLocaleString("en-US")}
                      {row.listPrice ? (
                        <span className="text-[13px] font-normal text-brand-neutral-600 line-through">${row.listPrice.toLocaleString("en-US")}</span>
                      ) : null}
                      {row.offerLabel ? <span className="text-[11px] tracking-wide uppercase">{row.offerLabel}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {trip.showPrice && trip.priceFrom > 0 ? (
          <StartBookingCard trip={trip} />
        ) : (
          // Price hidden: show the enquiry note instead.
          <div className="mt-6 rounded-md bg-[#fdf6ef] p-5 text-[16px] leading-relaxed text-brand-neutral-800 shadow-card-strong">
            <p>
              Interested in <strong className="text-brand-neutral-1000">{trip.title}</strong>? Send us an enquiry and our
              team will reply with a tailored quote for your group and dates.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e7dfd2] pt-4 text-[14px] font-semibold text-brand-neutral-900">
              <Link href="/customize-trip" className="hover:underline">
                Customize a Trip
              </Link>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

/**
 * Mobile-only fixed CTA bar — `md:hidden` mirrors the `md:sticky` on
 * `<aside>` above, so exactly one of the two "stay reachable while
 * scrolling" treatments is active at a given width. The extra bottom
 * padding (on top of the visible gap) adds the safe-area-inset-bottom
 * env variable, clearing the home-indicator inset on notched phones
 * instead of the bar sitting flush under it.
 *
 * Single Enquire Now CTA, so there's exactly one sticky contact path on mobile instead of it
 * competing with WhatsApp and Tawk chat for the same corner (both of
 * which stay reachable elsewhere — WhatsApp via the root layout's
 * floating button, chat via the enquiry form this now opens).
 */
function MobileBookingBar({ onEnquiry }: { onEnquiry: () => void }) {
  return (
    <div
      // Targeted by `globals.css` to hide the redundant global
      // WhatsApp button, a viewport-fixed singleton mounted once in
      // the root layout with no other relationship to this
      // page-specific bar. See that rule's own comment.
      id="mobile-booking-bar"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-brand-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card-strong md:hidden">
      <button
        type="button"
        onClick={onEnquiry}
        className="flex-1 rounded-pill bg-primary-500 px-5 py-3 font-poppins text-body-m font-medium text-white"
      >
        Enquire Now
      </button>
    </div>
  );
}
