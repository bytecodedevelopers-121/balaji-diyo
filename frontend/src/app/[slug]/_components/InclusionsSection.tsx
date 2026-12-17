import type { ComponentType } from "react";
import type { CostGroup, PackageDetail } from "../data";
import { InclusionsTabs } from "./InclusionsTabs";
import { BusIcon, DocumentIcon, FoodIcon, HealthIcon, HikerIcon, HotelIcon, IdCardIcon, InfoIcon, MapIcon, SignpostIcon, UsersIcon } from "./icons";

/**
 * Icon keys an admin can pick on a cost category (kept in sync by hand with
 * the admin's `COST_CATEGORY_ICONS` list). Legacy rows with no category icon
 * fall back to a guess from the category name.
 */
const ICONS_BY_KEY: Record<string, ComponentType<{ className?: string }>> = {
  transportation: BusIcon,
  accommodation: HotelIcon,
  food: FoodIcon,
  guide: UsersIcon,
  permits: SignpostIcon,
  gear: HikerIcon,
  document: DocumentIcon,
  "id-card": IdCardIcon,
  health: HealthIcon,
  map: MapIcon,
  info: InfoIcon,
};

const ICONS_BY_NAME: Record<string, string> = {
  Food: "food",
  "Food & Extras": "food",
  Accommodation: "accommodation",
  Transportation: "transportation",
  "Guide & Staff": "guide",
  "Permits & Documents": "permits",
  Gear: "gear",
};

/**
 * "What is included / excluded in this trek package?" — grouped by
 * category card, matching Figma nodes 1000006517 and 1000006645. Both
 * use the same light-blue treatment in the design; include items get a
 * check, exclude items get a cross for clarity.
 */
function CategoryCard({ category, icon, html, variant }: { category: string; icon?: string | null; html: string; variant: "include" | "exclude" }) {
  const CategoryIcon = ICONS_BY_KEY[icon ?? ICONS_BY_NAME[category] ?? ""] ?? InfoIcon;
  return (
    <div className={`rounded-2xl border bg-white p-5 ${variant === "include" ? "border-[#9ad5b3]" : "border-[#f4dd9a]"}`}>
      <h3 className={`flex items-center gap-2.5 border-b pb-3 ${variant === "include" ? "border-[#2f855a]/40" : "border-primary-300"} font-poppins text-heading-xl font-medium text-brand-neutral-900`}>
        <CategoryIcon className={`size-5 ${variant === "include" ? "text-[#2f855a]" : "text-primary-500"}`} />
        {category}
      </h3>
      {/* Admin-authored rich text. Lists get the design's check/cross bullets (see `.cost-list-*` in globals.css). */}
      <div
        className={`cost-list cost-list-${variant} mt-3 font-poppins text-body-l text-brand-neutral-900 [&_p]:mb-2 [&_strong]:font-bold [&_b]:font-bold [&_a]:text-primary-600 [&_a]:underline`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

function CategoryList({ groups, variant }: { groups: CostGroup[]; variant: "include" | "exclude" }) {
  if (groups.length === 0) {
    return <p className="rounded-2xl bg-white p-5 text-center text-body-l text-brand-neutral-700">Nothing listed yet.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <CategoryCard key={group.category} category={group.category} icon={group.icon} html={group.html} variant={variant} />
      ))}
    </div>
  );
}

export function InclusionsSection({ trip }: { trip: PackageDetail }) {
  return (
    <InclusionsTabs
      includedCount={trip.includes.length}
      excludedCount={trip.excludes.length}
      included={<CategoryList groups={trip.includes} variant="include" />}
      excluded={<CategoryList groups={trip.excludes} variant="exclude" />}
    />
  );
}
