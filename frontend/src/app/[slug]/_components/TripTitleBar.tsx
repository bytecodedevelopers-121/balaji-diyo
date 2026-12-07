import { publicEnv } from "@/lib/env";
import { type PackageDetail } from "../data";
import { TripActions } from "./TripActions";

/**
 * Breadcrumb, title, quick actions and the lead summary paragraph.
 * A plain Server Component — it can import `publicEnv` (server-only) directly
 * for the share URL.
 */
export function TripTitleBar({ trip }: { trip: PackageDetail }) {
  return (
    <div className="w-full pt-5 pb-2">
      {trip.breadcrumb.length > 0 ? (
        <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-brand-neutral-700">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {trip.breadcrumb.map((crumb, index) => (
              <li key={`${crumb}-${index}`} className="flex items-center gap-2">
                {index > 0 ? <span aria-hidden="true">→</span> : null}
                <span className={index === trip.breadcrumb.length - 1 ? "text-brand-neutral-1000" : undefined}>{crumb}</span>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div className="flex w-full flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 flex-col gap-4">
          <h1 className="text-[clamp(30px,5vw,46px)] leading-tight font-bold text-brand-neutral-1000">{trip.title}</h1>
        </div>

        <TripActions url={`${publicEnv.NEXT_PUBLIC_SITE_URL}/trip/${trip.slug}`} title={trip.title} />
      </div>

      <p className="mt-5 max-w-[860px] text-[17px] leading-[1.8] text-brand-neutral-900">{trip.intro}</p>
    </div>
  );
}
