import "server-only";
import { isProduction } from "./canonical";
import { buildSitemapIndex, buildUrlSet, xmlResponse, type SitemapEntry } from "./sitemap-xml";
import { tripHref } from "@/lib/trip-href";
import { getAllPackageSlugs } from "@/features/trips/api/get-package-slugs";
import { getAllCategorySlugsWithPackages } from "@/features/trips/api/get-category-by-slug";
import { getTeamMembers } from "@/features/team/api/get-team-members";

/**
 * Grouped sitemap: `/sitemap.xml` is an index pointing at one sitemap
 * file per content type (`/page-sitemap.xml`, `/package-sitemap.xml`, …).
 * This registry is the single source of truth for both the index and each
 * group's own route handler (`src/app/<name>-sitemap.xml/route.ts`), so
 * adding a group here means adding its one-line route file and nothing
 * else.
 *
 * Every group returns an empty set outside production, matching
 * robots.ts's noindex behavior on non-production deploys.
 */
export type SitemapGroupName =
  | "page"
  | "package"
  | "category"
  | "team";

interface SitemapGroup {
  name: SitemapGroupName;
  entries: () => Promise<SitemapEntry[]>;
}

/**
 * Real, confirmed-legacy or built-and-live top-level pages. Detail pages
 * and listing-style pages that resolve through the flat `/<slug>` route
 * (packages, categories, regions) live in their own groups below.
 */
const STATIC_PAGES: Array<{ path: string; priority: number }> = [
  { path: "/", priority: 1 },
  { path: "/packages", priority: 0.7 },
  { path: "/tours", priority: 0.7 },
  { path: "/trekking", priority: 0.7 },
  { path: "/expedition", priority: 0.7 },
  { path: "/destinations", priority: 0.7 },
  { path: "/gallery", priority: 0.7 },
  { path: "/blog", priority: 0.7 },
  { path: "/faq", priority: 0.7 },
  { path: "/inquiry", priority: 0.7 },
  { path: "/contact", priority: 0.7 },
  { path: "/reviews", priority: 0.7 },
  { path: "/about-us", priority: 0.7 },
  { path: "/company/team", priority: 0.7 },
  { path: "/company/legal-documents", priority: 0.7 },
  { path: "/company/terms-and-conditions", priority: 0.7 },
  { path: "/company/privacy-policy", priority: 0.7 },
  { path: "/company/refund-policy", priority: 0.7 },
];

const withSlug = <T extends { slug: string | null }>(item: T): item is T & { slug: string } => Boolean(item.slug);

const GROUPS: SitemapGroup[] = [
  {
    name: "page",
    entries: async () =>
      STATIC_PAGES.map(({ path, priority }) => ({ path, priority, changeFrequency: "weekly" as const })),
  },
  {
    name: "package",
    entries: async () =>
      (await getAllPackageSlugs()).map((slug) => ({
        path: tripHref(slug),
        priority: 0.8,
        changeFrequency: "weekly" as const,
      })),
  },
  {
    // Category-browse pages resolve through the flat `/<slug>` route.
    name: "category",
    entries: async () =>
      (await getAllCategorySlugsWithPackages()).map((slug) => ({ path: `/${slug}`, priority: 0.7, changeFrequency: "weekly" as const })),
  },
  {
    name: "team",
    entries: async () =>
      (await getTeamMembers()).filter(withSlug).map((member) => ({
        path: `/company/team/${member.slug}`,
        priority: 0.5,
        changeFrequency: "monthly" as const,
      })),
  },
];

const sitemapPath = (name: SitemapGroupName) => `/${name}-sitemap.xml`;

/** Response for one group's sitemap file — used by each `<name>-sitemap.xml/route.ts`. */
export async function sitemapGroupResponse(name: SitemapGroupName): Promise<Response> {
  const group = GROUPS.find((g) => g.name === name);
  const entries = group && isProduction() ? await group.entries() : [];
  return xmlResponse(buildUrlSet(entries));
}

/** Response for `/sitemap.xml` — the index of every group above. */
export function sitemapIndexResponse(): Response {
  const paths = isProduction() ? GROUPS.map((g) => sitemapPath(g.name)) : [];
  return xmlResponse(buildSitemapIndex(paths));
}
