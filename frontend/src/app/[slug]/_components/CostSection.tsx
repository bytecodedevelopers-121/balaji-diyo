import type { PackageDetail } from "../data";
import { EmptyNote } from "./SectionRow";

/** "Cost" — the package's price per person for each group size, with offers. */
export function CostSection({ trip }: { trip: PackageDetail }) {
  const rows = trip.showPrice ? (trip.priceRows ?? []) : [];
  if (rows.length === 0) {
    return <EmptyNote>Contact us for a tailored quote for your group and dates.</EmptyNote>;
  }
  return (
    <div>
      <h3 className="text-[26px] leading-tight font-medium text-brand-neutral-900">{trip.title} Cost</h3>
      <div className="mt-4 overflow-hidden rounded-md border border-[#e7dfd2]">
        <table className="w-full text-left text-[15px] text-brand-neutral-800">
          <thead className="bg-[#f0d9b5] text-[13px] tracking-wide uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Group size</th>
              <th className="px-4 py-3 text-right font-semibold">Price per person</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.groupSize} className="border-t border-[#e7dfd2]">
                <td className="px-4 py-3">{row.groupSize}</td>
                <td className="px-4 py-3 text-right">
                  <span className="font-semibold text-primary-500">${row.price.toLocaleString("en-US")}</span>
                  {row.listPrice ? (
                    <span className="ml-2 text-[13px] text-brand-neutral-600 line-through">${row.listPrice.toLocaleString("en-US")}</span>
                  ) : null}
                  {row.offerLabel ? (
                    <span className="ml-2 text-[11px] font-semibold tracking-wide text-primary-500 uppercase">{row.offerLabel}</span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] text-brand-neutral-700">
        Prices are per person and depend on group size. Add-ons are listed under Service Details &amp; Add-Ons.
      </p>
    </div>
  );
}
