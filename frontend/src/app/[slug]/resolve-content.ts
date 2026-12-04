import { getAllPackageSlugs, getPackageDetail, type PackageDetail } from "./data";
import { getCategoryBySlug, getAllCategorySlugsWithPackages } from "@/features/trips/api/get-category-by-slug";
import { getTripsByCategory } from "@/features/trips/api/get-trips";
import type { Category } from "@/features/trips/types/category.types";
import { getCmsPage } from "@/features/pages/api/get-cms-page";
import type { CmsPage } from "@/features/pages/types/cms-page.types";

/** What a flat `/<slug>` URL points at. Checked in this order, so real content wins a slug clash. */
export type ResolvedContent =
  | { type: "package"; trip: PackageDetail }
  | { type: "category"; category: Category; packageIds: string[] }
  // A page an admin created under Admin → Pages.
  | { type: "cms-page"; page: CmsPage };

export async function resolveContentBySlug(slug: string): Promise<ResolvedContent | null> {
  const trip = await getPackageDetail(slug);
  if (trip) return { type: "package", trip };

  const category = await getCategoryBySlug(slug);
  if (category) {
    const { items } = await getTripsByCategory(category.id, 1, 100);
    return { type: "category", category, packageIds: items.map((t) => t.id) };
  }

  const page = await getCmsPage(slug);
  return page ? { type: "cms-page", page } : null;
}

/** A package by slug, for the `/trip/<slug>` route. */
export async function resolvePackageBySlug(slug: string): Promise<PackageDetail | null> {
  return getPackageDetail(slug);
}

export async function getAllResolvableSlugs(): Promise<string[]> {
  return [...(await getAllPackageSlugs()), ...(await getAllCategorySlugsWithPackages())];
}
