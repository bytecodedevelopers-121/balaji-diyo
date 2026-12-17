import type { Metadata } from "next";
import Link from "next/link";
import { getCatalog, getDestinations } from "@/design/catalog";
import { COMPANY } from "@/design/company";
import { PHOTOS } from "@/design/photos";
import { Cta, Icon } from "@/design/components/ui";
import { Reveal } from "@/design/components/Reveal";
import { iconName } from "@/design/home-content";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { ABOUT_DEFAULTS, type AboutFeature } from "@/features/page-content/company-defaults";
import { buildMetadata } from "@/lib/seo/metadata";
import "./about.css";

export async function generateMetadata(): Promise<Metadata> {
  const { content } = resolveSection(await getPageSections("about"), "seo", ABOUT_DEFAULTS.seo);
  return buildMetadata({ title: content.title, description: content.description, path: "/about-us" });
}

function Features({ items }: { items: AboutFeature[] }) {
  return (
    <ul className="abx-list">
      {items.filter((x) => x.title).map((x, i) => (
        <li key={i}>
          <span className="abx-ic"><Icon name={iconName(x.icon)} /></span>
          <div>
            <h3>{x.title}</h3>
            <p>{x.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Img({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt ?? ""} loading="lazy" />;
}

const background = (image: string) => ({ backgroundImage: `url("${image}")` });

export default async function AboutPage() {
  // Every section is edited in the admin: Page Content → About Us.
  const [sections, packages] = await Promise.all([getPageSections("about"), getCatalog().catch(() => [])]);
  const destinations = await getDestinations(packages).catch(() => []);
  const hero = resolveSection(sections, "hero", ABOUT_DEFAULTS.hero, ["subtitle"]);
  const who = resolveSection(sections, "who", ABOUT_DEFAULTS.who, ["eyebrow", "titleAccent", "text"]);
  const banner = resolveSection(sections, "banner", ABOUT_DEFAULTS.banner, ["text", "videoUrl"]);
  const numbers = resolveSection(sections, "stats", ABOUT_DEFAULTS.stats);
  const why = resolveSection(sections, "why", ABOUT_DEFAULTS.why, ["eyebrow", "titleAccent", "text"]);
  const photos = resolveSection(sections, "photos", ABOUT_DEFAULTS.photos);
  const cta = resolveSection(sections, "cta", ABOUT_DEFAULTS.cta, ["text", "buttonLabel", "secondButtonLabel"]);

  const ownStats = numbers.content.items.filter((x) => x.value);
  const stats = ownStats.length
    ? ownStats
    : [
        ...(packages.length ? [{ value: String(packages.length), label: "Travel Packages" }] : []),
        ...(destinations.length ? [{ value: String(destinations.length), label: "Destinations" }] : []),
        { value: String(COMPANY.offices.length), label: "Offices" },
        { value: "24/7", label: "Trip Support" },
      ];
  const strip = photos.content.items.filter((x) => x.image);

  // Credit the Wikimedia photos still in use; a photo replaced in the admin drops out of this list.
  const shown = [
    hero.isActive && hero.content.image,
    who.isActive && who.content.image,
    banner.isActive && banner.content.image,
    why.isActive && why.content.image,
    ...(photos.isActive ? strip.map((x) => x.image) : []),
  ];
  const credits = Object.values(PHOTOS).filter((p) => p.by && (shown.includes(p.full) || shown.includes(p.src)));

  return (
    <div className="abx">
      {hero.isActive ? (
        <section className="abx-hero" style={background(hero.content.image)}>
          <div className="wrap">
            <div className="abx-crumbs"><Link href="/">Home</Link> · About Us</div>
            <h1>{hero.content.title}</h1>
            <p>{hero.content.subtitle}</p>
          </div>
        </section>
      ) : (
        <div style={{ paddingTop: 70 }} />
      )}

      {who.isActive ? (
        <section className="sec">
          <div className="wrap abx-two">
            <Reveal>
              <div className="eyebrow">{who.content.eyebrow}</div>
              <h2 className="title">{who.content.title} <em>{who.content.titleAccent}</em></h2>
              <p style={{ whiteSpace: "pre-line" }}>{who.content.text}</p>
              <Features items={who.content.items} />
            </Reveal>
            <Reveal className="abx-media d1">
              <div className="abx-brush"><Img src={who.content.image} alt={who.content.imageAlt} /></div>
            </Reveal>
          </div>
        </section>
      ) : null}

      {banner.isActive ? (
        <section className="abx-band" style={background(banner.content.image)}>
          <Reveal className="wrap">
            <h2>{banner.content.title}</h2>
            <p style={{ whiteSpace: "pre-line" }}>{banner.content.text}</p>
            {banner.content.videoUrl ? (
              <a className="abx-play" href={banner.content.videoUrl} target="_blank" rel="noopener noreferrer" aria-label="Watch our video">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              </a>
            ) : null}
          </Reveal>
        </section>
      ) : null}

      {numbers.isActive ? (
        <div className="wrap">
          {/* The box overlaps the banner above; without the banner it sits in the normal flow. */}
          <dl className="abx-stats" style={banner.isActive ? undefined : { marginTop: 40 }}>
            {stats.map((x, i) => (
              <div key={i}>
                <dt>{x.label}</dt>
                <dd>{x.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {why.isActive ? (
        <section className="sec">
          <div className="wrap abx-two">
            <Reveal className="abx-media">
              <div className="abx-brush tall"><Img src={why.content.image} alt={why.content.imageAlt} /></div>
            </Reveal>
            <Reveal className="d1">
              <div className="eyebrow">{why.content.eyebrow}</div>
              <h2 className="title">{why.content.title} <em>{why.content.titleAccent}</em></h2>
              <p style={{ whiteSpace: "pre-line" }}>{why.content.text}</p>
              <Features items={why.content.items} />
            </Reveal>
          </div>
        </section>
      ) : null}

      {photos.isActive && strip.length ? (
        <section aria-label="Photos from our journeys">
          <div className="abx-strip">
            {strip.map((x, i) => <Img key={i} src={x.image} alt={x.imageAlt} />)}
          </div>
        </section>
      ) : null}

      {credits.length ? (
        <details className="abx-credits">
          <summary>Photo credits</summary>
          Wikimedia Commons:{" "}
          {credits.map((p, i) => (
            <span key={p.page}>
              {i > 0 ? "; " : ""}
              <a href={p.page} target="_blank" rel="noopener noreferrer">{p.caption} – {p.by}, {p.license}</a>
            </span>
          ))}
        </details>
      ) : null}

      {cta.isActive ? <Cta content={cta.content} /> : null}
    </div>
  );
}
