import type { Metadata } from "next";
import { getCatalog, getDestinations, packagesFor } from "@/design/catalog";
import { Cta, PageHero, SectionTitle } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { DESTINATIONS_PAGE_DEFAULTS } from "@/features/page-content/listing-defaults";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("destinations"), "seo", DESTINATIONS_PAGE_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/destinations" });
}

export default async function DestinationsPage() {
  const packages = await getCatalog();
  const destinations = await getDestinations(packages);
  const sections = await getPageSections("destinations");
  const hero = resolveSection(sections, "hero", DESTINATIONS_PAGE_DEFAULTS.hero, ["subtitle"]);
  const grid = resolveSection(sections, "grid", DESTINATIONS_PAGE_DEFAULTS.grid, ["eyebrow", "titleAccent", "text"]);
  const buttonLabel = grid.content.buttonLabel || DESTINATIONS_PAGE_DEFAULTS.grid.buttonLabel;

  return (
    <>
      <PageHero title={hero.content.title} sub={hero.content.subtitle} crumb="Destinations" image={hero.isActive ? hero.content.image : undefined} edge="wave" />
      <section className="sec dest-sec">
        <div className="wrap">
          {grid.isActive ? (
            <SectionTitle eyebrow={grid.content.eyebrow || undefined} lead={grid.content.text || undefined}>
              {grid.content.title} {grid.content.titleAccent ? <em>{grid.content.titleAccent}</em> : null}
            </SectionTitle>
          ) : null}
          <div className="dest-grid">
            {destinations.map((d, i) => {
              const count = packagesFor(packages, d).length;
              return (
                <Reveal key={d.slug} href={`/destinations/${d.slug}`} className={`dest-tile${i === 0 ? " featured" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {d.image ? <img src={d.image} alt={d.name} loading={i < 3 ? "eager" : "lazy"} style={{ objectPosition: d.position }} /> : null}
                  <div className="dest-top">
                    {d.country ? <span className="dest-chip">{d.country}</span> : <span />}
                    {count ? (
                      <span className="dest-count">
                        {count} package{count > 1 ? "s" : ""}
                      </span>
                    ) : null}
                  </div>
                  <div className="dest-body">
                    <span className="dest-num" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3>{d.name}</h3>
                    {d.text ? <p>{d.text}</p> : null}
                    <span className="dest-go">
                      {buttonLabel}
                      <span className="dest-arrow" aria-hidden="true">→</span>
                    </span>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>
      <Cta />
    </>
  );
}
