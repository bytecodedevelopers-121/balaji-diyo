import type { Metadata } from "next";
import { getCatalog, getDestinations, packagesFor } from "@/design/catalog";
import { Cta, PageHero } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";

export const metadata: Metadata = buildMetadata({ title: "Destinations", description: "Sacred cities, Himalayan valleys and jungle trails.", path: "/destinations" });

export default async function DestinationsPage() {
  const packages = await getCatalog();
  const destinations = await getDestinations(packages);
  return (
    <>
      <PageHero title="Destinations" sub="Sacred cities, Himalayan valleys and jungle trails." />
      <section className="sec">
        <div className="wrap">
          <div className="tgrid g3">
            {destinations.map((d) => {
              const count = packagesFor(packages, d).length;
              return (
                <Reveal key={d.slug} href={`/destinations/${d.slug}`} className="card tilt">
                  <div className="art">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.image} alt={d.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: d.position }} />
                    {d.country ? <span className="tag">{d.country}</span> : null}
                  </div>
                  <div className="body">
                    <h3>{d.name}</h3>
                    <p style={{ fontSize: ".93rem" }}>{d.text}</p>
                    <span style={{ color: "var(--red)", fontWeight: 700, marginTop: "auto" }}>
                      {count ? `${count} package${count > 1 ? "s" : ""} →` : "Explore →"}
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
