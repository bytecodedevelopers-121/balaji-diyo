"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Destination } from "../catalog.shared";

/** Expanding destination panels; advances on its own and pauses while hovered. */
export function DestinationSlider({ destinations, counts }: { destinations: Destination[]; counts: number[] }) {
  const [active, setActive] = useState(0);
  const hold = useRef(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!hold.current && !document.hidden) setActive((i) => (i + 1) % destinations.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [destinations.length]);

  return (
    <div className="dxp" onMouseLeave={() => (hold.current = false)}>
      {destinations.map((d, i) => (
        <article
          key={d.slug}
          className={i === active ? "dp on" : "dp"}
          tabIndex={0}
          onMouseEnter={() => {
            hold.current = true;
            setActive(i);
          }}
          onFocus={() => setActive(i)}
          onClick={() => setActive(i)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d.image ? <img src={d.image} alt={d.name} style={{ objectPosition: d.position }} loading="lazy" /> : null}
          <div className="dsh" />
          <div className="dnum">0{i + 1}</div>
          <div className="dtx">
            <small>{d.country}</small>
            <h4>{d.name}</h4>
            <p>{d.text}</p>
            <div className="dact">
              <span>{counts[i] ? `${counts[i]} package${counts[i] > 1 ? "s" : ""}` : ""}</span>
              <Link className="btn red sm" href={`/destinations/${d.slug}`}>Explore →</Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
