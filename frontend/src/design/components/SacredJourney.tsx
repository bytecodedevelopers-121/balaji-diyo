"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { tripHref } from "@/lib/trip-href";
import type { CardPackage } from "../catalog.shared";

const INTERVAL_MS = 2000;

function PackageSlide({ pkg, eyebrow }: { pkg: CardPackage; eyebrow: string }) {
  const href = tripHref(pkg.slug);
  const facts = [pkg.days ? `${pkg.days} ${pkg.durationType}` : "", pkg.region ?? "", pkg.difficulty ?? ""].filter(Boolean);
  return (
    <>
      <div className="tiltimg">
        <div className="tilt">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pkg.image ?? "/design/d-valley.jpg"} alt={pkg.title} loading="lazy" style={{ aspectRatio: "4 / 5", objectFit: "cover" }} />
        </div>
      </div>
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2 className="title">{pkg.title}</h2>
        {pkg.summary ? <p className="lead">{pkg.summary}</p> : null}
        {facts.length ? <p style={{ marginTop: 16, color: "var(--gold-d)", fontWeight: 600 }}>{facts.join("  ·  ")}</p> : null}
        {pkg.price ? (
          <p style={{ marginTop: 12, fontSize: "1.5rem", fontWeight: 800, color: "var(--red)" }}>From US${pkg.price.toLocaleString("en-US")}</p>
        ) : null}
        <div style={{ marginTop: 26, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link className="btn gold wt" href={`/book-now/${pkg.slug}`}>Book Now</Link>
          <Link className="btn ghost" href={href}>View Details</Link>
        </div>
      </div>
    </>
  );
}

/**
 * Home page "Sacred Journey, Beyond Borders": a slider of the packages ticked for it in the admin.
 */
export function SacredJourney({ packages, eyebrow }: { packages: CardPackage[]; eyebrow: string }) {
  const [active, setActive] = useState(0);
  const hold = useRef(false);
  const count = Math.max(packages.length, 1);
  const current = active % count;

  useEffect(() => {
    if (count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!hold.current && !document.hidden) setActive((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [count, active]);


  const arrow = (label: string, symbol: string, step: number) => (
    <button type="button" className="btn ghost sm" aria-label={label} onClick={() => setActive((current + step + count) % count)}>{symbol}</button>
  );

  return (
    <div
      aria-roledescription="carousel"
      onMouseEnter={() => (hold.current = true)}
      onMouseLeave={() => (hold.current = false)}
      onFocus={() => (hold.current = true)}
      onBlur={() => (hold.current = false)}
    >
      {/* All slides share one grid cell, so the section keeps the height of the tallest. */}
      <div style={{ display: "grid" }}>
        {packages.map((pkg, i) => (
          <div
            key={pkg.id}
            className="kfeat"
            aria-hidden={i !== current}
            style={{
              gridArea: "1 / 1",
              minWidth: 0,
              opacity: i === current ? 1 : 0,
              visibility: i === current ? "visible" : "hidden",
              transform: i === current ? "none" : "translateX(40px)",
              transition: "opacity .6s, transform .6s, visibility .6s",
            }}
          >
            <PackageSlide pkg={pkg} eyebrow={eyebrow} />
          </div>
        ))}
      </div>

      {count > 1 ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 14, marginTop: 34, flexWrap: "wrap" }}>
          {arrow("Previous package", "←", -1)}
          {packages.map((pkg, i) => (
            <button
              key={pkg.id}
              type="button"
              aria-label={`Show package ${i + 1}`}
              aria-current={i === current}
              onClick={() => setActive(i)}
              style={{ width: i === current ? 30 : 10, height: 10, borderRadius: 10, border: 0, padding: 0, cursor: "pointer", background: i === current ? "var(--red)" : "var(--gold)", transition: "width .3s" }}
            />
          ))}
          {arrow("Next package", "→", 1)}
        </div>
      ) : null}
    </div>
  );
}
