import type { Category } from "@/types/category";

/**
 * Tour types are stored as "destination" categories: one of the built-in ones below, or one an
 * admin created (marked with `extraField1 = "tour-type"`). Every other destination category is a
 * destination (Pokhara, Chitwan, ...).
 */
export const TOUR_TYPE_MARKER = "tour-type";

/**
 * The website's three listing pages, by category slug (the first slug is the current one, the
 * second an older name). Keep in step with frontend/src/design/catalog.shared.ts.
 */
export const BUILT_IN_TOUR_TYPES = [
  { slugs: ["tour", "nepal-tour-packages"], label: "Tours" },
  { slugs: ["trekking", "trekking-routes-in-nepal"], label: "Trekking" },
  { slugs: ["expedition", "nepal-peak-climbing"], label: "Expedition" },
];

const builtInFor = (c: Category) => BUILT_IN_TOUR_TYPES.find((t) => c.slug && t.slugs.includes(c.slug));

export const isBuiltInTourType = (c: Category) => Boolean(builtInFor(c));

export const isTourType = (c: Category) => c.extraField1 === TOUR_TYPE_MARKER || isBuiltInTourType(c);

/** Tour types for pickers: the built-in ones first (website order), then active ones an admin created. */
export function findTourTypes(categories: Category[]): Category[] {
  const builtIn = BUILT_IN_TOUR_TYPES.flatMap(
    (t) => t.slugs.map((slug) => categories.find((c) => c.slug === slug)).find(Boolean) ?? [],
  );
  return [...builtIn, ...categories.filter((c) => isTourType(c) && !isBuiltInTourType(c) && c.isActive)];
}

/** Display name of a tour type: the website label for built-ins, otherwise the category title. */
export const tourTypeLabel = (c: Category) => builtInFor(c)?.label ?? c.title;

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
