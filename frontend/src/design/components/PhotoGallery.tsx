"use client";

import { useState } from "react";
import { PHOTOS, PHOTO_CATEGORIES } from "../photos";

/** Photo grid with optional category filter; click a photo to zoom. Photographer credits stay visible. */
export function PhotoGallery({ keys, filter = false }: { keys: string[]; filter?: boolean }) {
  const [category, setCategory] = useState("all");
  const shown = keys.map((k) => PHOTOS[k]).filter((p) => p && (category === "all" || p.category === category));
  return (
    <>
      {filter ? (
        <div className="gfil">
          {PHOTO_CATEGORIES.map(([key, label]) => (
            <button key={key} type="button" className={`btn ${key === category ? "red" : "line"} sm`} onClick={() => setCategory(key)}>{label}</button>
          ))}
        </div>
      ) : null}
      <div className="pgal">
        {shown.map((p) => (
          <figure key={p.src}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.src} alt={p.caption} loading="lazy" data-zoom={p.full} />
            <figcaption>
              {p.caption}
              {p.by ? (
                <small style={{ display: "block" }}>
                  <a href={p.page} target="_blank" rel="noopener noreferrer">{p.by} · {p.license}</a>
                </small>
              ) : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
