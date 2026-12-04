"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tripHref } from "@/lib/trip-href";
import { CATEGORIES, CATEGORY_KEYS, type CardPackage } from "../catalog.shared";

const LIMIT = 6;
const LIST_ID = "hero-search-results";

export type SearchPackage = Pick<CardPackage, "id" | "slug" | "title" | "region" | "summary" | "image" | "days" | "durationType" | "price" | "categories">;

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * From the first letter: every typed word must start a word of the name or place. From three letters
 * a match anywhere (name, place, description) counts too, listed after the closer ones.
 */
function findMatches(packages: SearchPackage[], query: string): SearchPackage[] {
  const typed = words(query);
  if (!typed.length) return [];
  const needle = query.trim().toLowerCase();
  const starts = (text: string) => {
    const own = words(text);
    return typed.every((t) => own.some((w) => w.startsWith(t)));
  };
  const rank = (p: SearchPackage) => {
    if (starts(p.title)) return 0;
    if (starts(`${p.title} ${p.region ?? ""}`)) return 1;
    if (needle.length >= 3 && `${p.title} ${p.region ?? ""} ${p.summary}`.toLowerCase().includes(needle)) return 2;
    return -1;
  };
  return packages
    .map((p) => ({ p, r: rank(p) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.p);
}

/** The home hero search: suggests packages while typing; the button opens the full results. */
export function HeroSearch({ packages }: { packages: SearchPackage[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [days, setDays] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const matches = findMatches(packages, query).filter(
    (p) => (!category || p.categories.some((c) => c === category)) && (!days || p.days <= Number(days)),
  );
  const shown = matches.slice(0, LIMIT);
  const visible = open && query.trim().length > 0;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") return setOpen(false);
    if (!visible || !shown.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 && step < 0 ? shown.length - 1 : (i + step + shown.length) % shown.length));
    } else if (event.key === "Enter" && shown[active]) {
      event.preventDefault();
      router.push(tripHref(shown[active].slug));
    }
  };

  return (
    <form
      className="hx-search"
      action="/packages"
      role="search"
      aria-label="Search packages"
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label className="s1">
        <span>Search</span>
        <input
          name="q"
          type="search"
          placeholder="Kailash, Everest…"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={visible}
          aria-controls={LIST_ID}
          aria-activedescendant={visible && shown[active] ? `${LIST_ID}-${active}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
      </label>
      <label className="s2">
        <span>Category</span>
        <select name="category" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All journeys</option>
          {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORIES[k].name}</option>)}
        </select>
      </label>
      <label className="s3">
        <span>Duration</span>
        <select name="days" value={days} onChange={(event) => setDays(event.target.value)}>
          <option value="">Any length</option>
          <option value="5">Up to 5 days</option>
          <option value="10">Up to 10 days</option>
          <option value="30">Up to 30 days</option>
        </select>
      </label>
      <button className="btn red" type="submit">Search</button>

      {/* Opens upwards: the search bar sits near the bottom of the hero, which clips what hangs below. */}
      {visible ? (
        <div
          id={LIST_ID}
          role="listbox"
          aria-label="Matching packages"
          // Keeps focus in the field, so a click on a suggestion is not lost to the list closing first.
          onMouseDown={(event) => event.preventDefault()}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: "calc(100% + 8px)",
            maxHeight: "min(340px, 34vh)",
            overflowY: "auto",
            background: "#fff",
            borderRadius: 14,
            border: "1px solid #ecd9a8",
            boxShadow: "0 24px 60px -18px rgba(0,0,0,.6)",
            padding: 6,
            textAlign: "left",
          }}
        >
          {shown.map((p, i) => (
            <Link
              key={p.id}
              id={`${LIST_ID}-${i}`}
              role="option"
              aria-selected={i === active}
              href={tripHref(p.slug)}
              onMouseEnter={() => setActive(i)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: 8, borderRadius: 10, background: i === active ? "#fff3e6" : "transparent" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image ?? "/design/d-valley.jpg"} alt="" style={{ width: 58, height: 44, objectFit: "cover", borderRadius: 8, flex: "none" }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: "block", color: "var(--red)", fontSize: ".94rem", lineHeight: 1.3 }}>{p.title}</b>
                <small style={{ color: "#7a5410" }}>{[`${p.days} ${p.durationType}`, p.region].filter(Boolean).join(" · ")}</small>
              </span>
              {p.price ? <b style={{ color: "#7a5410", fontSize: ".9rem", whiteSpace: "nowrap" }}>US${p.price.toLocaleString("en-US")}</b> : null}
            </Link>
          ))}
          {shown.length === 0 ? <p style={{ padding: 10, color: "#7a5410" }}>No matching packages.</p> : null}
          {matches.length > shown.length ? (
            <button type="submit" style={{ width: "100%", padding: 10, border: 0, background: "none", color: "var(--red)", fontWeight: 700, cursor: "pointer" }}>
              See all {matches.length} results →
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
