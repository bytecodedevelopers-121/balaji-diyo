"use client";

import { useState } from "react";
import { PHOTOS, PHOTO_CATEGORIES } from "../photos";

/** Wikimedia photos: the grid loads the 960px copy, or the 1920px one (`full`) on large and high-density screens. */
function srcSet(src: string, full: string): string | undefined {
  return /\/1920px-/.test(full) ? `${src} 960w, ${full} 1920w` : undefined;
}

/** One photo in the grid; `credit` links to the photographer's licence page. */
export interface GridPhoto {
  src: string;
  full?: string;
  caption: string;
  category: string;
  credit?: { text: string; href?: string };
  /** Trip page the photo belongs to, when its album is linked to a package. */
  tripHref?: string;
}

/** Built-in photo set (photos.ts) with optional category filter; click a photo to zoom. Photographer credits stay visible. */
export function PhotoGallery({ keys, filter = false }: { keys: string[]; filter?: boolean }) {
  const photos: GridPhoto[] = keys
    .map((k) => PHOTOS[k])
    .filter(Boolean)
    .map((p) => ({
      src: p.src,
      full: p.full,
      caption: p.caption,
      category: p.category,
      credit: p.by ? { text: `${p.by} · ${p.license}`, href: p.page } : undefined,
    }));
  return <PhotoGrid photos={photos} categories={filter ? PHOTO_CATEGORIES : undefined} />;
}

/** Photo grid; with `categories` (first entry = "all") it shows filter chips. */
export function PhotoGrid({ photos, categories }: { photos: GridPhoto[]; categories?: [string, string][] }) {
  const [category, setCategory] = useState(categories?.[0]?.[0] ?? "all");
  const all = !categories || category === categories[0][0];
  const shown = photos.filter((p) => all || p.category === category);
  return (
    <>
      {categories ? (
        <div className="gfil chiprow" role="toolbar" aria-label="Filter photos">
          {categories.map(([key, label]) => (
            <button key={key} type="button" className={key === category ? "chip on" : "chip"} aria-pressed={key === category} onClick={() => setCategory(key)}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {/* Remounting on a filter change replays the tile animation. */}
      <div className="pgal" key={category}>
        {shown.map((p, i) => (
          <figure key={p.src} className={i < 12 ? "pop" : "scrollin"} style={{ ["--d" as string]: `${Math.min(i, 11) * 55}ms` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.src}
              srcSet={p.full ? srcSet(p.src, p.full) : undefined}
              sizes="(max-width: 600px) 100vw, 50vw"
              alt={p.caption}
              loading={i < 8 ? "eager" : "lazy"}
              decoding="async"
              data-zoom={p.full ?? p.src}
            />
            {p.caption || p.credit || p.tripHref ? (
              <figcaption>
                {p.caption ? <b>{p.caption}</b> : null}
                {p.credit ? (
                  <small>
                    {p.credit.href ? (
                      <a href={p.credit.href} target="_blank" rel="noopener noreferrer">{p.credit.text}</a>
                    ) : (
                      p.credit.text
                    )}
                  </small>
                ) : null}
                {p.tripHref ? (
                  <a className="gtrip" href={p.tripHref}>View this trip →</a>
                ) : null}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>
    </>
  );
}
