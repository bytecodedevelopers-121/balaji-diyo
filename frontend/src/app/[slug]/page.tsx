import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CmsProse } from "@/components/ui/CmsProse";
import { PackageCard } from "@/design/components/PackageCard";
import { Cta, PageHero } from "@/design/components/ui";
import { getCatalog } from "@/design/catalog";
import { stripHtml, truncate } from "@/design/format";
import { buildMetadata } from "@/lib/seo/metadata";
import { tripHref } from "@/lib/trip-href";
import { getAllResolvableSlugs, resolveContentBySlug } from "./resolve-content";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return (await getAllResolvableSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const content = await resolveContentBySlug(slug);
  if (!content) return buildMetadata({ title: "Page Not Found", path: `/${slug}`, noIndex: true });

  if (content.type === "category") {
    const { category } = content;
    return buildMetadata({ title: category.title, description: truncate(stripHtml(category.description), 200), path: `/${category.slug}`, image: category.imageUrl ?? undefined });
  }
  if (content.type === "cms-page") {
    const { page } = content;
    return buildMetadata({ title: page.meta?.metaTitle || page.title, description: page.meta?.metaDescription || truncate(stripHtml(page.content), 200), path: `/${page.slug ?? slug}` });
  }
  return buildMetadata({ title: content.trip.title, path: tripHref(content.trip.slug) });
}

/** Flat `/<slug>` URLs: old package links, category pages and pages created in the admin. */
export default async function FlatSlugPage({ params }: PageProps) {
  const { slug } = await params;
  const content = await resolveContentBySlug(slug);
  if (!content) notFound();

  // Package pages live at /trip/<slug>; keep old links and bookmarks working.
  if (content.type === "package") permanentRedirect(tripHref(content.trip.slug));

  if (content.type === "category") {
    const { category } = content;
    const packages = (await getCatalog()).filter((p) => content.packageIds.includes(p.id));
    return (
      <>
        <PageHero title={category.title} />
        <section className="sec">
          <div className="wrap">
            {category.description ? <CmsProse html={category.description} className="mb-10" /> : null}
            <div className="tgrid g3">{packages.map((p) => <PackageCard key={p.id} pkg={p} />)}</div>
          </div>
        </section>
        <Cta />
      </>
    );
  }

  const { page } = content;
  return (
    <>
      <PageHero title={page.title} />
      <section className="sec">
        <div className="wrap article">
          <CmsProse html={page.content ?? ""} />
          {page.linkedPagePath ? (
            <Link href={page.linkedPagePath} className="btn red" style={{ marginTop: 24 }}>
              Continue to {page.linkedPageLabel || "the next page"} →
            </Link>
          ) : null}
        </div>
      </section>
    </>
  );
}
