import type { Metadata } from "next";
import { PhotoGallery, PhotoGrid, type GridPhoto } from "@/design/components/PhotoGallery";
import { Cta, PageHero } from "@/design/components/ui";
import { PHOTOS } from "@/design/photos";
import { apiFetch } from "@/lib/api/api-client";
import { tripHref } from "@/lib/trip-href";
import { buildMetadata } from "@/lib/seo/metadata";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { GALLERY_DEFAULTS } from "@/features/page-content/listing-defaults";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("gallery"), "seo", GALLERY_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/gallery" });
}

interface ShowcaseImage {
  url: string;
  albumSlug: string | null;
  packageSlug?: string | null;
  caption?: string | null;
  credit?: string | null;
}
interface Showcase {
  destinations?: { albums: { slug: string | null; title: string; displayOrder: number }[]; images: ShowcaseImage[] }[];
}

/** Credits are saved as "Photo: <name> · <licence> · <link>". */
function parseCredit(credit: string | null | undefined): GridPhoto["credit"] {
  if (!credit) return undefined;
  const parts = credit.replace(/^Photo:\s*/, "").split(" · ");
  const href = /^https?:\/\//.test(parts[parts.length - 1]) ? parts.pop() : undefined;
  return { text: parts.join(" · "), href };
}

/** Albums and photos managed in the admin (Gallery Albums), ordered by album. */
async function adminGallery(): Promise<{ photos: GridPhoto[]; categories: [string, string][] }> {
  const data = await apiFetch<Showcase>("/gallery-albums/showcase", { next: { revalidate: 900, tags: ["gallery"] } }).catch(() => null);
  const albums = (data?.destinations ?? [])
    .flatMap((d) => d.albums)
    .filter((a) => a.slug)
    .sort((x, y) => x.displayOrder - y.displayOrder || x.title.localeCompare(y.title));
  const order = new Map(albums.map((a, i) => [a.slug, i]));
  const seen = new Set<string>();
  const photos = (data?.destinations ?? [])
    .flatMap((d) => d.images)
    .filter((img) => !seen.has(img.url) && seen.add(img.url))
    .sort((x, y) => (order.get(x.albumSlug) ?? 999) - (order.get(y.albumSlug) ?? 999))
    .map((img) => ({ src: img.url, caption: img.caption ?? "", category: img.albumSlug ?? "", credit: parseCredit(img.credit),
      tripHref: img.packageSlug ? tripHref(img.packageSlug) : undefined,
    }));
  const used = new Set(photos.map((p) => p.category));
  const categories: [string, string][] = [["all", "All photos"], ...albums.filter((a) => used.has(a.slug!)).map((a): [string, string] => [a.slug!, a.title])];
  return { photos, categories };
}

export default async function GalleryPage() {
  // Banner text and photo are editable in the admin (Page Content → Gallery Page).
  // Photos come from the admin's Gallery Albums; the built-in set shows only while none exist.
  const [admin, sections] = await Promise.all([adminGallery(), getPageSections("gallery")]);
  const hero = resolveSection(sections, "hero", GALLERY_DEFAULTS.hero, ["subtitle"]);
  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Gallery" image={hero.isActive ? hero.content.image : undefined} edge="flags" />
      <section className="sec galx">
        <div className="wrap">
          <div className="sechead">
            <span className="eyebrow">Moments from the trail</span>
            <h2>Every photo, a journey</h2>
          </div>
          {admin.photos.length ? (
            <PhotoGrid photos={admin.photos} categories={admin.categories.length > 2 ? admin.categories : undefined} />
          ) : (
            <PhotoGallery keys={Object.keys(PHOTOS)} filter />
          )}
          <p className="gcred">Photos marked with a photographer&apos;s name are from Wikimedia Commons under Creative Commons licences.</p>
        </div>
      </section>
      <Cta />
    </>
  );
}
