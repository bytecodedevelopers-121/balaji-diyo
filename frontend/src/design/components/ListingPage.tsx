import { CATEGORIES, getCatalog, type CategoryKey } from "../catalog";
import { PackageFilter } from "./PackageFilter";
import { Cta, PageHero } from "./ui";

export async function CategoryListing({ category }: { category: CategoryKey }) {
  const packages = (await getCatalog()).filter((p) => p.categories.includes(category));
  const { name, text } = CATEGORIES[category];
  return (
    <>
      <PageHero title={name} sub={text} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <PackageFilter packages={packages} />
        </div>
      </section>
      <Cta />
    </>
  );
}
