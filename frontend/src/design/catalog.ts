import "server-only";
import { apiFetch } from "@/lib/api/api-client";
import { lowestPrice } from "@/features/trips/lib/lowest-price";
import type { RawPackagePriceGroup } from "@/features/trips/types/trip.types";
import type { Paginated } from "@/types/api.types";
import { DESIGN_DESTINATIONS } from "./destinations";
import { PHOTOS } from "./photos";
import { stripHtml } from "./format";
import { CATEGORIES, CATEGORY_KEYS, type CardPackage, type CategoryKey, type Destination } from "./catalog.shared";

export * from "./catalog.shared";

interface RawPackage {
  id: string;
  slug: string | null;
  title: string;
  abstract?: string | null;
  imageUrl?: string | null;
  duration?: number | string;
  durationType?: string;
  maxAltitude?: string | null;
  isFeatured?: boolean;
  isPopular?: boolean;
  showPrice?: boolean;
  popularSortOrder?: number;
  grade?: { title: string } | null;
  destination?: { id: string; title: string } | null;
  categories?: { id: string }[];
  priceGroups?: RawPackagePriceGroup[];
}

/** Template photo used when a package has no featured image uploaded yet. */
const FALLBACK_PHOTOS: Record<string, string> = {
  "muktinath-yatra": "muktinath",
  "pashupatinath-kathmandu-pilgrimage": "pashupati",
  "everest-base-camp-trek": "everest-nuptse",
};

function fallbackImage(slug: string): string | null {
  if (slug.startsWith("kailash")) return "/design/kailash-heli.jpg";
  const key = FALLBACK_PHOTOS[slug];
  return key ? (PHOTOS[key]?.src ?? null) : null;
}

interface RawCategory {
  id: string;
  slug: string | null;
  title: string;
  description?: string | null;
  extraField1?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  isActive?: boolean;
  type?: { key: string } | null;
}

/** Short cache: destinations and packages added in the admin should appear quickly. */
const REVALIDATE_SECONDS = 60;

function getCategories() {
  return apiFetch<Paginated<RawCategory>>("/categories?perPage=100", {
    next: { revalidate: REVALIDATE_SECONDS, tags: ["categories"] },
  }).catch(() => null);
}

async function categoryIds(): Promise<Record<CategoryKey, string | null>> {
  const page = await getCategories();
  const bySlug = new Map((page?.items ?? []).map((c) => [c.slug, c.id]));
  return Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, CATEGORIES[key].slugs.map((s) => bySlug.get(s)).find(Boolean) ?? null]),
  ) as Record<CategoryKey, string | null>;
}

/** Every active package, in the admin's order. Returns [] when the API is unreachable so pages still render. */
export async function getCatalog(): Promise<CardPackage[]> {
  const [ids, page] = await Promise.all([
    categoryIds(),
    apiFetch<Paginated<RawPackage>>("/packages?perPage=100", { next: { revalidate: REVALIDATE_SECONDS, tags: ["trips"] } }).catch(
      () => null,
    ),
  ]);
  return (page?.items ?? []).flatMap((p) => {
    if (!p.slug) return [];
    const own = new Set((p.categories ?? []).map((c) => c.id));
    return [
      {
        id: p.id,
        slug: p.slug,
        title: p.title,
        summary: stripHtml(p.abstract),
        image: p.imageUrl ?? fallbackImage(p.slug),
        days: Number(p.duration) || 0,
        durationType: p.durationType?.toLowerCase() ?? "days",
        altitude: p.maxAltitude ?? null,
        difficulty: p.grade?.title ?? null,
        region: p.destination?.title ?? null,
        destinationId: p.destination?.id ?? null,
        price: p.showPrice === false ? null : lowestPrice(p.priceGroups) ?? null,
        categories: CATEGORY_KEYS.filter((key) => ids[key] && own.has(ids[key])),
        isFeatured: Boolean(p.isFeatured),
        isSacred: Boolean(p.isPopular),
        sacredOrder: p.popularSortOrder ?? 0,
      },
    ];
  });
}

/** The words that identify a design destination in a title or admin destination name. */
const keywords = (name: string, slug: string) => [slug, name.split(/[ ·]+/)[0]!.toLowerCase()];

/**
 * The design's destinations first (with their photos and texts), then every other destination created in
 * the admin. An admin destination whose name matches a design one (e.g. "Janakpur") is merged into it.
 */
export async function getDestinations(packages: CardPackage[]): Promise<Destination[]> {
  const listingSlugs = new Set(CATEGORY_KEYS.flatMap((key) => CATEGORIES[key].slugs));
  const own = ((await getCategories())?.items ?? []).filter(
    (c) =>
      c.type?.key === "destination" &&
      !c.parentId &&
      c.isActive !== false &&
      c.extraField1 !== "tour-type" &&
      !(c.slug && listingSlugs.has(c.slug)),
  );

  const merged = new Set<string>();
  const designed = DESIGN_DESTINATIONS.map((d) => {
    const words = keywords(d.name, d.slug);
    const matches = own.filter((c) => words.some((w) => c.title.toLowerCase().includes(w)));
    matches.forEach((c) => merged.add(c.id));
    const text = matches.map((c) => stripHtml(c.description)).find(Boolean);
    const image = matches.map((c) => c.imageUrl).find(Boolean);
    return { ...d, image: image || d.image, text: text || d.text, categoryIds: matches.map((c) => c.id) };
  });

  const used = new Set(designed.map((d) => d.slug));
  const added = own
    .filter((c) => !merged.has(c.id))
    .map((c) => {
      let slug = c.slug ?? (c.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || c.id);
      if (used.has(slug)) slug = `${slug}-${c.id.slice(-4)}`;
      used.add(slug);
      return {
        slug,
        name: c.title,
        country: "",
        text: stripHtml(c.description),
        image: c.imageUrl ?? packages.find((p) => p.destinationId === c.id && p.image)?.image ?? "/design/d-valley.jpg",
        position: "50% 50%",
        gallery: [],
        categoryIds: [c.id],
      };
    });

  return [...designed, ...added];
}

/** Packages of a destination: those assigned to it in the admin, plus any that name it. */
export function packagesFor(list: CardPackage[], destination: Destination): CardPackage[] {
  const words = keywords(destination.name, destination.slug);
  return list.filter((p) => {
    if (p.destinationId && destination.categoryIds.includes(p.destinationId)) return true;
    const haystack = `${p.title} ${p.region ?? ""} ${p.slug}`.toLowerCase();
    return words.some((w) => haystack.includes(w));
  });
}
