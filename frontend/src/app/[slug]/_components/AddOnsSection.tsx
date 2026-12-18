import { CmsProse } from "@/components/ui/CmsProse";
import { TRIP_DEFAULTS, withTripName, type TripPageContent } from "@/features/page-content/trip-defaults";
import type { PackageDetail } from "../data";
import { AddOnToggle } from "./AddOnToggle";

/**
 * "Add-ons & Options" — a peach card explaining how a traveler can join the
 * trip (solo into a group, small group, solo private, private), followed by
 * the package's priced add-ons when it has any. The text is editable in
 * Admin → Page Content → Trip Pages.
 */
export function AddOnsSection({
  trip,
  copy = TRIP_DEFAULTS.addons,
}: {
  trip: PackageDetail;
  /** Heading and text from Admin → Page Content → Trip Pages; `{trip}` = package name. */
  copy?: TripPageContent["addons"];
}) {
  return (
    <section>
      <h3 className="text-[32px] leading-tight font-bold text-brand-neutral-900">Add-ons &amp; Options</h3>
      <div className="mt-5 rounded-md bg-[#fdf3d6] p-6 text-[16px] leading-[1.75] text-brand-neutral-800 sm:p-7">
        {copy.title ? (
          <h4 className="text-[21px] leading-snug font-bold text-brand-neutral-900">{withTripName(copy.title, trip.title)}</h4>
        ) : null}
        {copy.body ? (
          <CmsProse
            html={withTripName(copy.body, trip.title)}
            className="mt-4 !text-[16px] !leading-[1.75] !text-brand-neutral-800 [&_p]:mt-4 [&_ul]:mt-3"
          />
        ) : null}

        {trip.addOns.length > 0 ? (
          <div className="mt-6 border-t border-[#f4e0a6] pt-5">
            <p className="font-bold text-brand-neutral-900">Optional add-ons</p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {trip.addOns.map((addOn) => (
                <li key={addOn.label}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span>{addOn.label}</span>
                    <span className="flex items-center font-semibold text-brand-neutral-900">
                      {trip.showPrice ? `US$${addOn.price.toLocaleString()} / ${addOn.unit}` : null}
                      {trip.showPrice ? <AddOnToggle label={addOn.label} /> : null}
                    </span>
                  </div>
                  {addOn.description ? (
                    <CmsProse html={addOn.description} className="mt-1 !text-[14px] !leading-[1.6] !text-brand-neutral-700 [&_p]:mt-1" />
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
