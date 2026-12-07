import type { Metadata } from "next";
import { getCatalog } from "@/design/catalog";
import { PackageFilter } from "@/design/components/PackageFilter";
import { Cta, PageHero } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({ title: "All Packages", description: "Tours, treks and expeditions.", path: "/packages" });

export default async function PackagesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; days?: string }> }) {
  const [initial, packages] = await Promise.all([searchParams, getCatalog()]);
  return (
    <>
      <PageHero title="All Packages" sub="Pilgrimage tours, treks and expeditions in one place." crumb="Packages" />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <PackageFilter key={JSON.stringify(initial)} packages={packages} showCategory initial={initial} />
        </div>
      </section>
      <Cta />
    </>
  );
}
