import Link from "next/link";
import type { ReactNode } from "react";
import { ICONS, type IconName } from "../icons";
import { Reveal } from "@/design/components/Reveal";

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className ? `ico ${className}` : "ico"}
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** Page banner used at the top of every inner page. With `image`: a tall, slowly zooming photo with an animated title. */
/** Shown on pages that don't set a banner photo of their own (same photo as the About Us banner). */
const DEFAULT_HERO_IMAGE =
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/ManasarovarKailashPrayerFlags.jpg/1280px-ManasarovarKailashPrayerFlags.jpg";

/** Inner-page banner, same look as the About Us page: photo + dark overlay, centered text, torn mountain edge. */
export function PageHero({
  title,
  sub,
  crumb,
  image,
  edge = "torn",
}: {
  title: string;
  sub?: string;
  crumb?: string;
  image?: string;
  /** Bottom edge of the banner: torn mountain line (default), smooth wave with a gold line, prayer-flag garland, or a soft two-layer mountain range. */
  edge?: "torn" | "wave" | "flags" | "peaks";
}) {
  return (
    <section className={`phero pha${edge === "torn" ? "" : ` pha-${edge}`}`} style={{ backgroundImage: `url("${image || DEFAULT_HERO_IMAGE}")` }}>
      <div className="wrap">
        <div className="pha-crumbs">
          <Link href="/">Home</Link> · {crumb ?? title}
        </div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
    </section>
  );
}

export function SectionTitle({ eyebrow, children, lead }: { eyebrow?: string; children: ReactNode; lead?: string }) {
  return (
    <Reveal className="center">
      {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
      <h2 className="title">{children}</h2>
      {lead ? <p className="lead">{lead}</p> : null}
    </Reveal>
  );
}

const CTA_COPY = {
  title: "Plan your sacred journey with us",
  text: "Tell us your dates and group size – we reply with a tailored itinerary.",
  buttonLabel: "Send Inquiry",
  buttonHref: "/inquiry",
  secondButtonLabel: "Contact Us",
  secondButtonHref: "/contact",
};

export function Cta({ content = CTA_COPY }: { content?: typeof CTA_COPY }) {
  return (
    <section className="sec" style={{ paddingTop: 20 }}>
      <div className="wrap">
        <Reveal className="cta">
          <div>
            <h2>{content.title}</h2>
            <p style={{ opacity: 0.9, marginTop: 6 }}>{content.text}</p>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {content.buttonLabel ? <Link className="btn gold wt" href={content.buttonHref}>{content.buttonLabel}</Link> : null}
            {content.secondButtonLabel ? (
              <Link className="btn ghost" style={{ color: "#fff", borderColor: "#fff" }} href={content.secondButtonHref}>{content.secondButtonLabel}</Link>
            ) : null}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="center" style={{ gridColumn: "1/-1", padding: 40 }}>{children}</p>;
}
