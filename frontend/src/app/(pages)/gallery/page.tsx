import type { Metadata } from "next";
import { PhotoGallery } from "@/design/components/PhotoGallery";
import { Cta, PageHero } from "@/design/components/ui";
import { PHOTOS } from "@/design/photos";
import { apiFetch } from "@/lib/api/api-client";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "Photo Gallery", description: "Temples, lakes, jungles and Himalayan trails.", path: "/gallery" });

interface Showcase {
  destinations?: { images: { url: string }[] }[];
}

/** Photos uploaded in the admin (Gallery) are listed first, then the destination photo set. */
async function uploadedPhotos(): Promise<string[]> {
  const data = await apiFetch<Showcase>("/gallery-albums/showcase", { next: { revalidate: 900, tags: ["gallery"] } }).catch(() => null);
  return [...new Set((data?.destinations ?? []).flatMap((d) => d.images.map((i) => i.url)))];
}

export default async function GalleryPage() {
  const uploaded = await uploadedPhotos();
  return (
    <>
      <PageHero title="Photo Gallery" sub="Temples, lakes, jungles and Himalayan trails from the journeys we run." crumb="Gallery" />
      <section className="sec" style={{ paddingTop: 30 }}>
        <div className="wrap">
          {uploaded.length ? (
            <div className="pgal" style={{ marginBottom: 60 }}>
              {uploaded.map((url) => (
                <figure key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="Trip photo" loading="lazy" data-zoom={url} />
                </figure>
              ))}
            </div>
          ) : null}
          <PhotoGallery keys={Object.keys(PHOTOS)} filter />
          <p className="gcred">Photos marked with a photographer&apos;s name are from Wikimedia Commons under Creative Commons licences.</p>
        </div>
      </section>
      <Cta />
    </>
  );
}
