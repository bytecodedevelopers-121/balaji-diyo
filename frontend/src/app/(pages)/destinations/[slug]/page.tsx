import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORIES, CATEGORY_KEYS, getCatalog, getDestinations, packagesFor } from "@/design/catalog";
import { PhotoGallery } from "@/design/components/PhotoGallery";
import { PackageCard } from "@/design/components/PackageCard";
import { Cta, Empty } from "@/design/components/ui";
import { buildMetadata } from "@/lib/seo/metadata";
import { Reveal } from "@/design/components/Reveal";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function load(slug: string) {
  const packages = await getCatalog();
  const destinations = await getDestinations(packages);
  return { packages, destinations, destination: destinations.find((d) => d.slug === slug) };
}

export async function generateStaticParams() {
  const { destinations } = await load("");
  return destinations.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const { destination: d } = await load(slug);
  return buildMetadata({ title: d?.name ?? "Page Not Found", description: d?.text, path: `/destinations/${slug}`, noIndex: !d });
}

export default async function DestinationPage({ params }: PageProps) {
  const { slug } = await params;
  const { packages, destinations, destination } = await load(slug);
  if (!destination) notFound();
  const list = packagesFor(packages, destination);
  const groups = [
    ...CATEGORY_KEYS.map((key) => ({ name: CATEGORIES[key].name, items: list.filter((p) => p.categories.includes(key)) })),
    { name: "More packages", items: list.filter((p) => p.categories.length === 0) },
  ].filter((group) => group.items.length);

  return (
    <>
      <section className="dhero" style={{ ...(destination.image ? { backgroundImage: `url('${destination.image}')` } : { backgroundColor: "#1c0d0a" }), backgroundPosition: destination.position }}>
        <div className="wrap">
          <div className="crumbs"><Link href="/">Home</Link> · <Link href="/destinations">Destinations</Link> · {destination.name}</div>
          {destination.country ? <span className="dtag">{destination.country}</span> : null}
          <h1>{destination.name}</h1>
        </div>
      </section>
      <section className="sec">
        <div className="wrap">
          {destination.text ? (
            <Reveal className="center" style={{ maxWidth: 820, margin: "0 auto 40px" }}>
              <p className="lead">{destination.text}</p>
            </Reveal>
          ) : null}
          <Reveal className="center" style={{ marginBottom: 30 }}>
            <h2 className="title">Packages in <em>{destination.name}</em></h2>
          </Reveal>
          {groups.length ? (
            groups.map((group) => (
              <div key={group.name} style={{ marginTop: 34 }}>
                <h3 style={{ marginBottom: 16 }}>{group.name}</h3>
                <div className="tgrid g3">{group.items.map((p) => <PackageCard key={p.id} pkg={p} />)}</div>
              </div>
            ))
          ) : (
            <div className="tgrid g3"><Empty>No packages listed yet – send us an inquiry.</Empty></div>
          )}
          {destination.gallery.length ? (
            <>
              <Reveal className="center" style={{ margin: "70px 0 24px" }}>
                <h2 className="title">Photos from <em>{destination.name}</em></h2>
              </Reveal>
              <PhotoGallery keys={destination.gallery} />
            </>
          ) : null}
          <Reveal className="center" style={{ marginTop: 70 }}>
            <h3 style={{ marginBottom: 14 }}>Explore other destinations</h3>
            <div className="dother">
              {destinations.filter((d) => d.slug !== slug).map((d) => (
                <Link key={d.slug} className="btn line sm" href={`/destinations/${d.slug}`}>{d.name}</Link>
              ))}
            </div>
          </Reveal>
        </div>
      </section>
      <Cta />
    </>
  );
}
