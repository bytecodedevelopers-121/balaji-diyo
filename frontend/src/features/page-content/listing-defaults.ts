import gallery from "./gallery-defaults.json";
import blog from "./blog-defaults.json";
import reviews from "./reviews-defaults.json";
import packages from "./packages-defaults.json";
import tours from "./tours-defaults.json";
import trekking from "./trekking-defaults.json";
import expedition from "./expedition-defaults.json";
import destinations from "./destinations-defaults.json";
import type { SeoContent } from "./company-defaults";

/**
 * Built-in copy of the Gallery, Blog and Destinations pages. The CMS (admin → Page Content) overrides it section by section.
 * Switching the banner off in the admin keeps the title but drops the photo.
 */
export interface ListingPageContent {
  seo: SeoContent;
  hero: { title: string; subtitle: string; image: string };
}

export const GALLERY_DEFAULTS: ListingPageContent = gallery;
export const BLOG_DEFAULTS: ListingPageContent = blog;
export const REVIEWS_PAGE_DEFAULTS: ListingPageContent = reviews;
export const PACKAGES_PAGE_DEFAULTS: ListingPageContent = packages;
/** The Tours, Trekking and Expedition listing pages, keyed by their Page Content key. */
export const CATEGORY_PAGE_DEFAULTS: Record<"tours" | "trekking" | "expedition", ListingPageContent> = { tours, trekking, expedition };
/** The Destinations page also has an editable heading above its cards. */
export interface DestinationsPageContent extends ListingPageContent {
  grid: { eyebrow: string; title: string; titleAccent: string; text: string; buttonLabel: string };
}

export const DESTINATIONS_PAGE_DEFAULTS: DestinationsPageContent = destinations;
