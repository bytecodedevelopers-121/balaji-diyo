import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildMetadata } from "@/lib/seo/metadata";
import { tripHref } from "@/lib/trip-href";
import { getAllPackageSlugs, overviewText } from "../../[slug]/data";
import { resolvePackageBySlug } from "../../[slug]/resolve-content";
import { PackageDetailView } from "../../[slug]/_components/PackageDetailView";
import { apiFetch } from "@/lib/api/api-client";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { TRIP_DEFAULTS } from "@/features/page-content/trip-defaults";

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Package detail pages live at `/trip/<slug>` (the old flat `/<slug>` URL
 * redirects here — see `app/[slug]/page.tsx`).
 */
export async function generateStaticParams() {
  return (await getAllPackageSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const trip = await resolvePackageBySlug(slug);
  if (!trip) return buildMetadata({ title: "Page Not Found", path: tripHref(slug), noIndex: true });

  return buildMetadata({
    title: `${trip.title} | ${trip.quickFacts.find((fact) => fact.label === "Duration")?.value}`,
    description: overviewText(trip, 200),
    path: tripHref(trip.slug),
    image: trip.heroImages[0],
  });
}

/** Photos from the admin's gallery albums linked to this package (none when the request fails). */
async function packageAlbumPhotos(packageId: string): Promise<string[]> {
  const photos = await apiFetch<{ url: string }[]>(`/gallery-albums/package/${encodeURIComponent(packageId)}/photos`, {
    next: { revalidate: 900, tags: ["gallery"] },
  }).catch(() => []);
  return photos.map((photo) => photo.url);
}

export default async function TripPage({ params }: PageProps) {
  const { slug } = await params;
  const trip = await resolvePackageBySlug(slug);
  if (!trip) notFound();

  // "Add-ons & Options" text, shared by every trip page (Admin → Page Content → Trip Pages).
  const [albumPhotos, sections] = await Promise.all([packageAlbumPhotos(trip.id), getPageSections("trip")]);
  const addOns = resolveSection(sections, "addons", TRIP_DEFAULTS.addons, ["title"]);
  const platforms = resolveSection(sections, "reviewPlatforms", TRIP_DEFAULTS.reviewPlatforms);
  return (
    <PackageDetailView
      trip={trip}
      reviewPlatforms={platforms.isActive ? platforms.content.platforms : []}
      albumPhotos={albumPhotos}
      addOnsCopy={addOns.isActive ? addOns.content : { title: "", body: "" }}
    />
  );
}
