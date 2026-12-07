"use client";

import { useEffect, useState } from "react";

const INTERVAL_MS = 4000;

/** The hero's background photos from the admin, sliding one after another over the design's photo. */
export function HeroSlides({ images }: { images: string[] }) {
  const [active, setActive] = useState(0);
  const count = Math.max(images.length, 1);
  const current = active % count;

  useEffect(() => {
    if (count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [count]);

  return (
    <div className="hx-slides" aria-hidden="true">
      {images.map((src, i) => {
        // The shown photo sits in place, the one just shown leaves to the left, the rest wait on the right.
        const position = i === current ? 0 : i === (current - 1 + count) % count ? -100 : 100;
        return (
          <div
            key={`${i}-${src}`}
            style={{
              backgroundImage: `url(${JSON.stringify(src)})`,
              transform: `translateX(${position}%)`,
              // A waiting photo jumps back to the right unseen, so the loop never slides backwards.
              transition: position === 100 ? "none" : "transform .9s ease",
              visibility: position === 100 ? "hidden" : "visible",
            }}
          />
        );
      })}
    </div>
  );
}
