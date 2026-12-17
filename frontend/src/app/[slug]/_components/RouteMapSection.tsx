import { ChartNoAxesCombined, MapPin } from "lucide-react";
import type { PackageDetail } from "../data";
import { AltitudeChart } from "./AltitudeChart";
import { EmptyNote, SectionRow } from "./SectionRow";

const SUMMARY_CLASS =
  "flex cursor-pointer list-none items-center gap-3 py-4 text-[19px] font-medium text-brand-neutral-900 marker:hidden [&::-webkit-details-marker]:hidden";

/** "+" while closed, "−" while open — pure CSS off the parent `<details>`'s `group-open`. */
function Toggle() {
  return (
    <span aria-hidden="true" className="ml-auto text-[22px] leading-none text-brand-neutral-800">
      <span className="group-open:hidden">+</span>
      <span className="hidden group-open:inline">−</span>
    </span>
  );
}

/** " (origin m → destination m)", or whichever end exists; nothing when neither does. */
function elevRange(origin?: number, destination?: number) {
  const o = origin && origin > 0 ? origin : undefined;
  const d = destination && destination > 0 ? destination : undefined;
  if (o === undefined && d === undefined) return null;
  const text =
    o !== undefined && d !== undefined
      ? `${o.toLocaleString()} m → ${d.toLocaleString()} m`
      : `${(o ?? d)!.toLocaleString()} m`;
  return <span className="text-brand-neutral-700"> ({text})</span>;
}

/**
 * "Route Map" — a pale panel: the day-by-day outline on the left, and on the right a white card holding exclusive
 * the altitude chart (the interactive route map is hidden).
 */
export function RouteMapSection({ trip }: { trip: PackageDetail }) {
  const hasAltitude = trip.altitudeProfile.length > 0;
  const tripMapImage = trip.tripMapImageUrl;

  if (trip.shortItinerary.length === 0 && !hasAltitude && !tripMapImage) {
    return (
      <SectionRow id="map" label="Maps">
        <EmptyNote>The outline for this trip will be added soon.</EmptyNote>
      </SectionRow>
    );
  }

  return (
    <div id="map" className="grid gap-8 rounded-md bg-[#fbeedb] p-6 sm:p-8 min-[1280px]:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
      <div className="min-w-0">
        <h3 className="text-[26px] leading-tight font-medium text-brand-neutral-900">{trip.title} Outline Itinerary</h3>
        <ul className="mt-4 flex flex-col gap-2.5 text-[16px] leading-snug text-brand-neutral-900">
          {trip.shortItinerary.map((day) => (
            <li key={day.day}>
              <strong>Day {String(day.day).padStart(2, "0")}:</strong> {day.title}
              {elevRange(day.originM, day.destinationM ?? (day.altitudeM || undefined))}
              {day.stops && day.stops.length > 1 ? (
                <ul className="mt-1.5 ml-4 flex flex-col gap-1 text-[15px]">
                  {day.stops.map((stop, i) => (
                    <li key={i}>
                      <strong>Stop {i + 1}:</strong> {stop.title}
                      {elevRange(stop.originM, stop.destinationM)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      {hasAltitude || tripMapImage ? (
      <div className="min-w-0 self-start rounded-md bg-white px-5 shadow-card-soft">
          {tripMapImage ? (
            <details name="route-panel" open className="group border-b border-[#f3e8d6]">
              <summary className={SUMMARY_CLASS}>
                <MapPin aria-hidden="true" className="size-6 text-brand-neutral-600" strokeWidth={1.5} />
                Trip Map
                <Toggle />
              </summary>
              <div className="pb-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tripMapImage} alt={`${trip.title} trip map`} className="w-full rounded-sm" loading="lazy" />
              </div>
            </details>
          ) : null}
          {hasAltitude ? (
            <details name="route-panel" open={!tripMapImage} className="group">
              <summary className={SUMMARY_CLASS}>
                <ChartNoAxesCombined aria-hidden="true" className="size-6 text-brand-neutral-600" strokeWidth={1.5} />
                Altitude Chart
                <Toggle />
              </summary>
              <div className="pb-4">
                <AltitudeChart trip={trip} bare />
              </div>
            </details>
          ) : null}
      </div>
      ) : null}
    </div>
  );
}
