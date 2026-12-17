import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { queryKeys } from "@/lib/queryKeys";
import { categoryService } from "@/services/category.service";
import { useCategoryTypes } from "@/hooks/queries/useCategoryTypes";
import { cn } from "@/utils";
import { findTourTypes, tourTypeLabel } from "@/lib/tourTypes";

/**
 * "Where does this trip go?" in the package form: a package is placed by its
 * destination, then its type (Tours, Trekking, Expedition, ...). The type chips
 * write into `categoryIds`, which puts the package on that listing page of the
 * website; the destination field is passed in by the form.
 */

interface TripPlacementProps {
  categoryIds: string[];
  onChange: (categoryIds: string[]) => void;
  destinationPicker: ReactNode;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-logo-navy-dark bg-logo-navy-dark text-white"
          : "border-outline-variant bg-white text-on-surface-variant hover:border-logo-navy hover:text-logo-navy",
      )}
    >
      {children}
    </button>
  );
}

export function TripPlacement({ categoryIds, onChange, destinationPicker }: TripPlacementProps) {
  const { data: typesData } = useCategoryTypes({ perPage: 100 });
  const typeId = (typesData?.data.items ?? []).find((t) => t.key === "destination")?.id;

  const params = { typeId, perPage: 200 };
  const { data } = useQuery({
    queryKey: queryKeys.categories.list(params),
    queryFn: () => categoryService.getAll(params),
    enabled: !!typeId,
  });
  const tourTypes = useMemo(() => findTourTypes(data?.data.items ?? []), [data]);

  const selected = new Set(categoryIds);
  const picked = tourTypes.filter((t) => selected.has(t.id));

  const toggle = (id: string) => onChange(selected.has(id) ? categoryIds.filter((x) => x !== id) : [...categoryIds, id]);

  return (
    <div className="sm:col-span-2 rounded-2xl border border-[#efe6da] bg-site-row p-5">
      <div className="mb-4 flex items-center gap-2 text-logo-navy-dark">
        <MapPin className="size-4" />
        <h3 className="font-display text-base font-bold">Where does this trip go?</h3>
      </div>

      <div className="space-y-5">
        {destinationPicker}

        <div>
          <p className="mb-2 text-sm font-medium text-gray-700">Category</p>
          <div className="flex flex-wrap gap-2">
            {tourTypes.map((t) => (
              <Chip key={t.id} active={selected.has(t.id)} onClick={() => toggle(t.id)}>
                {tourTypeLabel(t)}
              </Chip>
            ))}
            {data && tourTypes.length === 0 && (
              <p className="text-sm text-gray-500">No categories yet — add them under Travel → Tour Category.</p>
            )}
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-on-surface-variant">
        {picked.length > 0
          ? `This package will be listed under: ${picked.map(tourTypeLabel).join(", ")}.`
          : "Pick a type, otherwise the package is not shown on the Tours, Trekking or Expedition pages."}
      </p>
    </div>
  );
}
