import Link from "next/link";
import { getCatalog, getDestinations, packagesFor } from "@/design/catalog";
import { COMPANY } from "@/design/company";
import { BlogCard } from "@/design/components/BlogCard";
import { DestinationSlider } from "@/design/components/DestinationSlider";
import { SacredJourney } from "@/design/components/SacredJourney";
import { HeroSearch } from "@/design/components/HeroSearch";
import { HeroSlides } from "@/design/components/HeroSlides";
import { PackageCard } from "@/design/components/PackageCard";
import { ReviewCards } from "@/design/components/ReviewCards";
import { Icon, SectionTitle } from "@/design/components/ui";
import {
  BLESSING_DEFAULTS,
  ASSOCIATED_DEFAULTS,
  BLOG_DEFAULTS,
  DESTINATIONS_DEFAULTS,
  FEATURED_DEFAULTS,
  HERO_DEFAULTS,
  MARQUEE_DEFAULTS,
  PARTNERS_DEFAULTS,
  REVIEWS_DEFAULTS,
  SACRED_DEFAULTS,
  WHY_DEFAULTS,
  iconName,
} from "@/design/home-content";
import { getPageSections, resolveSection } from "@/features/page-content/api";
import { getBlogs } from "@/features/blogs/api/get-blogs";
import { getTestimonials } from "@/features/testimonials/api/get-testimonials";
import { tripHref } from "@/lib/trip-href";
import { Reveal } from "@/design/components/Reveal";

export default async function HomePage() {
  // Every section is edited in the admin: Page Content → Home Page. An emptied optional field hides that part.
  const sections = await getPageSections("home");
  const hero = resolveSection(sections, "hero", HERO_DEFAULTS, ["badge", "headlineLine2", "description", "popularLabel"]);
  const marquee = resolveSection(sections, "marquee", MARQUEE_DEFAULTS);
  const sacredSection = resolveSection(sections, "sacred", SACRED_DEFAULTS, ["eyebrow"]);
  const featuredSection = resolveSection(sections, "featured", FEATURED_DEFAULTS, ["eyebrow", "titleAccent", "text", "buttonLabel"]);
  const places = resolveSection(sections, "destinations", DESTINATIONS_DEFAULTS, ["eyebrow", "titleAccent", "text", "buttonLabel"]);
  const voices = resolveSection(sections, "reviews", REVIEWS_DEFAULTS, ["eyebrow", "titleAccent"]);
  const blog = resolveSection(sections, "blog", BLOG_DEFAULTS, ["eyebrow", "titleAccent"]);

  const [packages, blogs, testimonials] = await Promise.all([
    getCatalog(),
    getBlogs({ perPage: blog.content.count }).then((r) => r.items ?? []).catch(() => []),
    getTestimonials().then((r) => r.items ?? []).catch(() => []),
  ]);
  // The destinations created in the admin.
  const destinations = await getDestinations(packages);
  // The home slider shows only a handful, those with a photo first (the full list is on the Destinations page).
  const sliderDestinations = [...destinations].sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image))).slice(0, 6);
  const featured = [...packages].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured)).slice(0, featuredSection.content.count);
  const kailash = packages.find((p) => p.slug.startsWith("kailash"));
  const kailashHref = kailash ? tripHref(kailash.slug) : "/inquiry";
  // The packages ticked for the "Sacred Journey" slider; with none ticked, the Kailash yatra alone.
  const ticked = packages.filter((p) => p.isSacred).sort((a, b) => a.sacredOrder - b.sacredOrder);
  const sacred = ticked.length ? ticked : kailash ? [kailash] : [];
  // Only reviews ticked "Featured" in admin, at most 6.
  const reviews = testimonials.filter((t) => t.isFeatured).slice(0, 6);

  const why = resolveSection(sections, "why", WHY_DEFAULTS, ["titleAccent", "captionSmall", "captionTitle"]);
  const blessing = resolveSection(sections, "blessing", BLESSING_DEFAULTS, ["titleAccent", "buttonLabel"]);
  const partners = resolveSection(sections, "partners", PARTNERS_DEFAULTS, ["titleAccent", "buttonLabel", "secondButtonLabel"]);
  const associated = resolveSection(sections, "associatedWith", ASSOCIATED_DEFAULTS);
  const associatedPartners = associated.content.partners.filter((p) => p.src);
  const words = marquee.content.items.filter((x) => x.text);
  const ownStats = why.content.stats.filter((x) => x.value);
  const stats = ownStats.length
    ? ownStats
    : [
        ...(packages.length ? [{ value: String(packages.length), label: "Travel packages" }] : []),
        ...(destinations.length ? [{ value: String(destinations.length), label: "Destinations" }] : []),
        { value: String(COMPANY.offices.length), label: "Offices" },
        { value: "24/7", label: "Support" },
      ];

  return (
    <>
      {hero.isActive ? (
        <section id="hero">
          <HeroSlides images={hero.content.images.map((x) => x.image).filter(Boolean)} />
          <div className="hx-wrap wrap">
            <div className="hero-copy hx-copy">
              {hero.content.badge ? <div className="hero-deva hx-tag">{hero.content.badge}</div> : null}
              <h1>
                <span className="l"><span>{hero.content.headlineLine1}</span></span>
                <span className="l"><span className="g">{hero.content.headlineLine2}</span></span>
              </h1>
              <p className="hero-sub">{hero.content.description}</p>
              <HeroSearch
                packages={packages.map(({ id, slug, title, region, summary, image, days, durationType, price, categories }) => ({
                  id, slug, title, region, summary, image, days, durationType, price, categories,
                }))}
              />
              <div className="hx-quick">
                <span>{hero.content.popularLabel}</span>
                {hero.content.links.filter((x) => x.label).map((x, i) => <Link key={i} href={x.href || kailashHref}>{x.label}</Link>)}
              </div>
            </div>
            <div className="bell2">
              <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
                <defs>
                  <clipPath id="bellclip" clipPathUnits="objectBoundingBox">
                    <path d="M0 1 C.07 1 .1 .96 .12 .86 C.14 .62 .13 .4 .21 .22 C.28 .08 .39 .02 .5 .02 C.61 .02 .72 .08 .79 .22 C.87 .4 .86 .62 .88 .86 C.9 .96 .93 1 1 1Z" />
                  </clipPath>
                </defs>
              </svg>
              <div className="bell-glass" />
              <svg className="bell-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 100 C7 100 10 94 12 84 C14 62 17 36 26 18 C33 6 41 2 50 2 C59 2 67 6 74 18 C83 36 86 62 88 84 C90 94 93 100 100 100Z" fill="none" stroke="#e9bc5a" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              </svg>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.content.logo} alt="Balaji Diyo Tours and Travels – Nepal DMC | B2B Deal" />
            </div>
          </div>
        </section>
      ) : null}

      {marquee.isActive && words.length ? (
        <div className="marq">
          <div>{[0, 1].flatMap((n) => words.map((w, i) => <span key={`${n}-${i}`}>{w.text}</span>))}</div>
        </div>
      ) : null}

      {sacredSection.isActive && sacred.length ? (
        <section className="sec dark" id="kfeat">
          <div className="wrap">
            <Reveal>
              <SacredJourney packages={sacred} eyebrow={sacredSection.content.eyebrow} />
            </Reveal>
          </div>
        </section>
      ) : null}

      {featuredSection.isActive && featured.length ? (
        <section className="sec">
          <div className="wrap">
            <SectionTitle eyebrow={featuredSection.content.eyebrow} lead={featuredSection.content.text}>
              {featuredSection.content.title} <em>{featuredSection.content.titleAccent}</em>
            </SectionTitle>
            <div className="tgrid g3" style={{ marginTop: 44, perspective: 1200 }}>
              {featured.map((p) => <PackageCard key={p.id} pkg={p} />)}
            </div>
            <div className="center" style={{ marginTop: 40 }}>
              {featuredSection.content.buttonLabel ? <Link className="btn red" href={featuredSection.content.buttonHref}>{featuredSection.content.buttonLabel}</Link> : null}
            </div>
          </div>
        </section>
      ) : null}

      {places.isActive && destinations.length ? (
        <section className="sec dark">
          <div className="wrap">
            <SectionTitle eyebrow={places.content.eyebrow} lead={places.content.text}>
              {places.content.title} <em>{places.content.titleAccent}</em>
            </SectionTitle>
            <DestinationSlider destinations={sliderDestinations} counts={sliderDestinations.map((d) => packagesFor(packages, d).length)} />
            {places.content.buttonLabel ? (
              <div className="center"><Link className="btn ghost" href={places.content.buttonHref}>{places.content.buttonLabel}</Link></div>
            ) : null}
          </div>
        </section>
      ) : null}

      {why.isActive ? (
        <section className="sec whyx2">
          <div className="wrap">
            <div className="wx">
              <Reveal className="wxl">
                <div className="wxcard">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={why.content.image} alt={why.content.imageAlt} loading="lazy" />
                  <div className="wxcap"><small>{why.content.captionSmall}</small><h4>{why.content.captionTitle}</h4></div>
                </div>
                <div className="wxst">
                  {stats.map((x, i) => <div key={i}><b>{x.value}</b><span>{x.label}</span></div>)}
                </div>
              </Reveal>
              <Reveal className="wxr d1">
                <div className="eyebrow">{why.content.eyebrow}</div>
                <h2 className="title">{why.content.title} <em>{why.content.titleAccent}</em></h2>
                <p className="wxlead" style={{ whiteSpace: "pre-line" }}>{why.content.text}</p>
                <div className="wxlist">
                  {why.content.items.filter((x) => x.title).map((x, i) => (
                    <Reveal key={i} className={`wxi d${Math.min(i, 3)}`}>
                      <div className="wxic"><Icon name={iconName(x.icon)} /></div>
                      <div><h3>{x.title}</h3><p>{x.text}</p></div>
                    </Reveal>
                  ))}
                </div>
              </Reveal>
            </div>
          </div>
        </section>
      ) : null}

      {voices.isActive && reviews.length ? (
        <section className="sec voices pcx">
          <div className="wrap">
            <SectionTitle eyebrow={voices.content.eyebrow}>{voices.content.title} <em>{voices.content.titleAccent}</em></SectionTitle>
            <ReviewCards reviews={reviews} />
            <div style={{ textAlign: "center", marginTop: 32 }}>
              <Link className="btn red" href="/reviews">View all</Link>
            </div>
          </div>
        </section>
      ) : null}

      {blog.isActive && blogs.length ? (
        <section className="sec">
          <div className="wrap">
            <SectionTitle eyebrow={blog.content.eyebrow}>{blog.content.title} <em>{blog.content.titleAccent}</em></SectionTitle>
            <div className="tgrid g3" style={{ marginTop: 36 }}>{blogs.map((b) => <BlogCard key={b.id} post={b} />)}</div>
          </div>
        </section>
      ) : null}

      {blessing.isActive ? (
        <section className="sec" style={{ background: "var(--cream2)" }}>
          <div className="wrap split">
            <Reveal className="">
              <div className="photo-frame tilt">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={blessing.content.image} alt={blessing.content.imageAlt} loading="lazy" />
              </div>
            </Reveal>
            <Reveal className="d1">
              <div className="eyebrow">{blessing.content.eyebrow}</div>
              <h2 className="title">{blessing.content.title} <em>{blessing.content.titleAccent}</em></h2>
              <p className="lead">{blessing.content.text}</p>
              <ul className="hl" style={{ margin: "22px 0" }}>
                {blessing.content.points.filter((x) => x.text).map((x, i) => <li key={i}>{x.text}</li>)}
              </ul>
              {blessing.content.buttonLabel ? <Link className="btn red" href={blessing.content.buttonHref}>{blessing.content.buttonLabel}</Link> : null}
            </Reveal>
          </div>
        </section>
      ) : null}

      {partners.isActive ? (
        <section className="sec">
          <div className="wrap split rev">
            <Reveal className="">
              <div className="eyebrow">{partners.content.eyebrow}</div>
              <h2 className="title">{partners.content.title} <em>{partners.content.titleAccent}</em></h2>
              <p className="lead">{partners.content.text}</p>
              <ul className="hl" style={{ margin: "22px 0" }}>
                {partners.content.points.filter((x) => x.text).map((x, i) => <li key={i}>{x.text}</li>)}
              </ul>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {partners.content.buttonLabel ? <Link className="btn red" href={partners.content.buttonHref}>{partners.content.buttonLabel}</Link> : null}
                {partners.content.secondButtonLabel ? <Link className="btn ghost" href={partners.content.secondButtonHref === "/contact" ? "/company/partner-with-us" : partners.content.secondButtonHref}>{partners.content.secondButtonLabel}</Link> : null}
              </div>
            </Reveal>
            <Reveal className="d1">
              <div className="photo-frame tilt">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={partners.content.image} alt={partners.content.imageAlt} loading="lazy" />
              </div>
            </Reveal>
          </div>
        </section>
      ) : null}

      {associated.isActive && associatedPartners.length > 0 ? (
        <section className="sec">
          <div className="wrap" style={{ textAlign: "center" }}>
            <h2 className="title">{associated.content.title}</h2>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "28px 44px", marginTop: 28 }}>
              {associatedPartners.map((p) => {
                // eslint-disable-next-line @next/next/no-img-element
                const logo = <img src={p.src} alt={p.name} title={p.name} loading="lazy" style={{ height: 64, width: "auto", maxWidth: 160, objectFit: "contain" }} />;
                return p.href ? (
                  <a key={p.name + p.src} href={p.href} target={p.href.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer" aria-label={p.name}>
                    {logo}
                  </a>
                ) : (
                  <span key={p.name + p.src}>{logo}</span>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
