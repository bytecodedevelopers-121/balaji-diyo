import { useCategories } from "@/hooks/queries/useCategories";
import { usePackagesForReorder } from "@/hooks/queries/usePackages";
import { useCategoryTypes } from "@/hooks/queries/useCategoryTypes";
import { findTourTypes, isTourType } from "@/lib/tourTypes";

/**
 * Destinations are the top-level "destination" categories that are not tour types.
 * A package belongs to one by its `destinationId`; its types are among its categories.
 */
export function useDestinations() {
  const types = useCategoryTypes({ perPage: 100 });
  const typeId = (types.data?.data.items ?? []).find((t) => t.key === "destination")?.id;
  const categories = useCategories({ typeId, perPage: 200 });
  const packages = usePackagesForReorder(true);

  const all = typeId ? (categories.data?.data.items ?? []) : [];

  return {
    typeId,
    destinations: all.filter((c) => !c.parentId && !isTourType(c)),
    tourTypes: findTourTypes(all),
    packages: packages.data ?? [],
    isLoading: types.isLoading || categories.isLoading || packages.isLoading,
    isError: types.isError || categories.isError || packages.isError,
  };
}
