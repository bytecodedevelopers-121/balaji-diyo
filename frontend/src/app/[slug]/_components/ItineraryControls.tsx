"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";

/** Every day card of the itinerary (`<details data-itin-day>` rendered by ItinerarySection). */
function dayCards(): HTMLDetailsElement[] {
  return Array.from(document.querySelectorAll<HTMLDetailsElement>("details[data-itin-day]"));
}

/**
 * Toolbar above the itinerary: a strip of day buttons (jump to a day and open
 * it) and an "Expand all / Collapse all" toggle. The day cards themselves are
 * plain `<details>` so the text is in the HTML for search engines and works
 * without JavaScript.
 */
export function ItineraryControls({ days }: { days: { day: number; title: string }[] }) {
  const [allOpen, setAllOpen] = useState(false);
  const [activeDay, setActiveDay] = useState<number | null>(null);

  // Keep the toggle label honest when a visitor opens/closes days by hand.
  useEffect(() => {
    const cards = dayCards();
    const sync = () => setAllOpen(cards.length > 0 && cards.every((card) => card.open));
    cards.forEach((card) => card.addEventListener("toggle", sync));
    sync();
    return () => cards.forEach((card) => card.removeEventListener("toggle", sync));
  }, []);

  // Highlight the day button for whichever day is in view.
  useEffect(() => {
    const cards = dayCards();
    if (!("IntersectionObserver" in window) || cards.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length === 0) return;
        const top = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        setActiveDay(Number((top.target as HTMLElement).dataset.itinDay));
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  const toggleAll = useCallback(() => {
    const next = !allOpen;
    dayCards().forEach((card) => {
      card.open = next;
    });
    setAllOpen(next);
  }, [allOpen]);

  const jumpTo = useCallback((day: number) => {
    const card = dayCards().find((el) => Number(el.dataset.itinDay) === day);
    if (!card) return;
    card.open = true;
    setActiveDay(day);
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#f4dd9a] bg-[#fffaf0] p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]" aria-label="Jump to a day">
        {days.map(({ day, title }) => (
          <button
            key={day}
            type="button"
            title={title}
            onClick={() => jumpTo(day)}
            aria-current={activeDay === day ? "step" : undefined}
            className={`shrink-0 rounded-pill border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
              activeDay === day
                ? "border-[#c8962e] bg-[#c8962e] text-white"
                : "border-[#e9d9bd] bg-white text-brand-neutral-800 hover:border-[#c8962e] hover:text-[#9a6f17]"
            }`}
          >
            Day {day}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={toggleAll}
        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-pill border border-[#c8962e] bg-white px-4 py-1.5 text-[13px] font-semibold text-[#9a6f17] transition-colors hover:bg-[#c8962e] hover:text-white"
      >
        {allOpen ? <ChevronsDownUp className="size-4" aria-hidden /> : <ChevronsUpDown className="size-4" aria-hidden />}
        {allOpen ? "Collapse all" : "Expand all"}
      </button>
    </div>
  );
}
