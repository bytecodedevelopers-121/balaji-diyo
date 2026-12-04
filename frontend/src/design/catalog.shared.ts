/** Types and constants safe to import from client components (the fetchers live in ./catalog). */
export type CategoryKey = "tour" | "trekking" | "expedition";

export const CATEGORIES: Record<CategoryKey, { name: string; text: string; path: string; slugs: string[] }> = {
  // `slugs`: the category pages (admin → Categories) that feed each listing; the first one that exists wins.
  tour: {
    name: "Tours",
    text: "Pilgrimage, heritage and leisure journeys across Nepal and the Kailash region.",
    path: "/tours",
    slugs: ["tour", "nepal-tour-packages"],
  },
  trekking: {
    name: "Trekking",
    text: "Himalayan trails from gentle teahouse walks to high-altitude circuits.",
    path: "/trekking",
    slugs: ["trekking", "trekking-routes-in-nepal"],
  },
  expedition: {
    name: "Expedition",
    text: "Guided peak climbing and mountaineering with expert Sherpa teams.",
    path: "/expedition",
    slugs: ["expedition", "nepal-peak-climbing"],
  },
};

export const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];

export interface CardPackage {
  id: string;
  slug: string;
  title: string;
  summary: string;
  image: string | null;
  days: number;
  durationType: string;
  altitude: string | null;
  difficulty: string | null;
  region: string | null;
  destinationId: string | null;
  price: number | null;
  categories: CategoryKey[];
  isFeatured: boolean;
  /** Ticked "Sacred Journey, Beyond Borders" in the admin (stored as `isPopular`), and its place in that slider. */
  isSacred: boolean;
  sacredOrder: number;
}

export interface Destination {
  slug: string;
  name: string;
  country: string;
  text: string;
  image: string;
  position: string;
  /** Keys into design/photos for the destination page's photo strip. */
  gallery: string[];
  /** Admin destinations (Travel → Destinations) that make up this one. */
  categoryIds: string[];
}
