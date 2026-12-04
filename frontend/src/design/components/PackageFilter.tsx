"use client";

import { useMemo, useState } from "react";
import { PackageCard } from "./PackageCard";
import { Empty } from "./ui";
import type { CardPackage } from "../catalog.shared";

const CATEGORY_OPTIONS = [["tour", "Tours"], ["trekking", "Trekking"], ["expedition", "Expedition"]] as const;

export function PackageFilter({
  packages,
  showCategory = false,
  initial = {},
}: {
  packages: CardPackage[];
  showCategory?: boolean;
  initial?: { q?: string; category?: string; days?: string };
}) {
  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState(initial.category ?? "");
  const [difficulty, setDifficulty] = useState("");
  const [days, setDays] = useState(initial.days ?? "");
  const [sort, setSort] = useState("");
  const difficulties = useMemo(
    () => [...new Set(packages.map((p) => p.difficulty).filter((d): d is string => Boolean(d)))],
    [packages],
  );

  const needle = q.trim().toLowerCase();
  const list = packages.filter(
    (p) =>
      (!needle || `${p.title} ${p.region ?? ""} ${p.summary}`.toLowerCase().includes(needle)) &&
      (!category || p.categories.some((c) => c === category)) &&
      (!difficulty || p.difficulty === difficulty) &&
      (!days || p.days <= Number(days)),
  );
  if (sort === "pa") list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort === "pd") list.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
  if (sort === "da") list.sort((a, b) => a.days - b.days);

  return (
    <>
      <div className="filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search packages…" aria-label="Search" />
        {showCategory ? (
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {CATEGORY_OPTIONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        ) : null}
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">
          <option value="">Any difficulty</option>
          {difficulties.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select value={days} onChange={(e) => setDays(e.target.value)} aria-label="Duration">
          <option value="">Any duration</option>
          <option value="5">Up to 5 days</option>
          <option value="10">Up to 10 days</option>
          <option value="30">Up to 30 days</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="">Recommended</option>
          <option value="pa">Price: low to high</option>
          <option value="pd">Price: high to low</option>
          <option value="da">Duration: shortest</option>
        </select>
      </div>
      <div className="tgrid g3">
        {list.length ? list.map((p) => <PackageCard key={p.id} pkg={p} />) : <Empty>No packages match your filters.</Empty>}
      </div>
    </>
  );
}
