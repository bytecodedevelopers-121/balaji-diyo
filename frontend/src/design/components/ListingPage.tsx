import { getCatalog, type CategoryKey } from "../catalog";
import { PackageFilter } from "./PackageFilter";
import { Cta, PageHero } from "./ui";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { CATEGORY_PAGE_DEFAULTS } from "@/features/page-content/listing-defaults";

export const CATEGORY_PAGE_KEY = { tour: "tours", trekking: "trekking", expedition: "expedition" } as const;

export async function CategoryListing({ category }: { category: CategoryKey }) {
  const pageKey = CATEGORY_PAGE_KEY[category];
  const [catalog, sections] = await Promise.all([getCatalog(), getPageSections(pageKey)]);
  const packages = catalog.filter((p) => p.categories.includes(category));
  const hero = resolveSection(sections, "hero", CATEGORY_PAGE_DEFAULTS[pageKey].hero, ["subtitle"]);
  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} image={hero.isActive ? hero.content.image : undefined} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <PackageFilter packages={packages} />
        </div>
      </section>
      <Cta />
    </>
  );
}
