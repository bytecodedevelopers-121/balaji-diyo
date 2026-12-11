"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";

type Tab = "includes" | "excludes";

/**
 * Switches between "What's included" and "What's not included" instead of
 * showing two long lists one after the other. Both panels are rendered (one
 * hidden), so the content is in the HTML for search engines. A link to
 * `#excludes` opens the second tab.
 */
export function InclusionsTabs({
  included,
  excluded,
  includedCount,
  excludedCount,
}: {
  included: ReactNode;
  excluded: ReactNode;
  includedCount: number;
  excludedCount: number;
}) {
  const [tab, setTab] = useState<Tab>("includes");
  const baseId = useId();

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === "#excludes") setTab("excludes");
      else if (window.location.hash === "#includes") setTab("includes");
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const tabs: { key: Tab; label: string; count: number; Icon: typeof Check }[] = [
    { key: "includes", label: "What's included", count: includedCount, Icon: Check },
    { key: "excludes", label: "Not included", count: excludedCount, Icon: X },
  ];

  return (
    <section id="includes" className="scroll-mt-32 rounded-2xl border border-[#f4dd9a] bg-[#fff0ee] p-4">
      <h2 className="text-center font-poppins text-raleway-3xl font-medium text-logo-navy">What does this package cover?</h2>

      <div role="tablist" aria-label="Included and not included" className="mx-auto mt-4 grid max-w-md grid-cols-2 gap-1 rounded-pill bg-white p-1 shadow-sm">
        {tabs.map(({ key, label, count, Icon }) => {
          const selected = tab === key;
          return (
            <button
              key={key}
              id={key === "excludes" ? "excludes" : `${baseId}-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${key}`}
              onClick={() => setTab(key)}
              className={`flex scroll-mt-32 items-center justify-center gap-1.5 rounded-pill px-3 py-2 text-[14px] font-semibold transition-colors ${
                selected
                  ? key === "includes"
                    ? "bg-[#2f855a] text-white"
                    : "bg-[#c53030] text-white"
                  : "text-brand-neutral-700 hover:bg-[#fdf3d6]"
              }`}
            >
              <Icon aria-hidden="true" className="size-4" strokeWidth={2.5} />
              {label}
              {count > 0 ? (
                <span className={`rounded-pill px-1.5 text-[11px] ${selected ? "bg-white/25" : "bg-[#f4e0a6]"}`}>{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div id={`${baseId}-panel-includes`} role="tabpanel" hidden={tab !== "includes"} className="mt-4">
        {included}
      </div>
      <div id={`${baseId}-panel-excludes`} role="tabpanel" hidden={tab !== "excludes"} className="mt-4">
        {excluded}
      </div>
    </section>
  );
}
