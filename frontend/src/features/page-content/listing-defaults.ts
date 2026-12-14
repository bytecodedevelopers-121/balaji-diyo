import gallery from "./gallery-defaults.json";
import blog from "./blog-defaults.json";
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
/** The Destinations page also has an editable heading above its cards. */
export interface DestinationsPageContent extends ListingPageContent {
  grid: { eyebrow: string; title: string; titleAccent: string; text: string; buttonLabel: string };
}

export const DESTINATIONS_PAGE_DEFAULTS: DestinationsPageContent = destinations;
