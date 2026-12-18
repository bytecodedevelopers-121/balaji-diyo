import type { Metadata } from "next";
import { getCatalog } from "@/design/catalog";
import { PackageFilter } from "@/design/components/PackageFilter";
import { Cta, PageHero } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { PACKAGES_PAGE_DEFAULTS } from "@/features/page-content/listing-defaults";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("packages"), "seo", PACKAGES_PAGE_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/packages" });
}

export default async function PackagesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; days?: string }> }) {
  const [initial, packages, sections] = await Promise.all([searchParams, getCatalog(), getPageSections("packages")]);
  const hero = resolveSection(sections, "hero", PACKAGES_PAGE_DEFAULTS.hero, ["subtitle"]);
  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Packages" image={hero.isActive ? hero.content.image : undefined} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <PackageFilter key={JSON.stringify(initial)} packages={packages} showCategory initial={initial} />
        </div>
      </section>
      <Cta />
    </>
  );
}
