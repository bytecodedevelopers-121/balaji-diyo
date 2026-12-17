import Link from "next/link";
import { enquireHref, tripHref } from "@/lib/trip-href";
import { CATEGORIES, type CardPackage } from "../catalog.shared";
import { truncate } from "../format";
import { Icon } from "./ui";
import { Reveal } from "@/design/components/Reveal";

export function PackageCard({ pkg }: { pkg: CardPackage }) {
  const category = pkg.categories[0];
  return (
    <Reveal as="article" className="card tilt">
      <Link href={tripHref(pkg.slug)} className="art">
        {pkg.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pkg.image} alt={pkg.title} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : null}
        {category ? <span className="tag">{CATEGORIES[category].name}</span> : null}
      </Link>
      <div className="body">
        <h3>
          <Link href={tripHref(pkg.slug)}>{pkg.title}</Link>
        </h3>
        <div className="meta">
          {pkg.days ? <span><Icon name="clock" /> <b>{pkg.days}</b> {pkg.durationType}</span> : null}
          {pkg.altitude ? <span><Icon name="mountain" /> <b>{pkg.altitude}</b></span> : null}
          {pkg.region ? <span><Icon name="pin" /> {pkg.region}</span> : null}
          {pkg.difficulty ? <span><Icon name="bolt" /> {pkg.difficulty}</span> : null}
        </div>
        {pkg.summary ? <p style={{ fontSize: ".93rem", color: "#9a6f12" }}>{truncate(pkg.summary, 118)}</p> : null}
        {pkg.price ? (
          <p style={{ margin: "6px 0 0", fontSize: ".9rem", color: "#555" }}>
            From <b style={{ color: "#8a0f15", fontSize: "1.15rem" }}>US${pkg.price.toLocaleString("en-US")}</b> / person
          </p>
        ) : null}
        <div className="foot">
          <Link className="btn ghost sm" href={tripHref(pkg.slug)}>View Details</Link>
          <Link className="btn red sm" href={enquireHref(pkg.id)}>Enquire Now</Link>
        </div>
      </div>
    </Reveal>
  );
}
