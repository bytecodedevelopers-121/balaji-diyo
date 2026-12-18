"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface ShowcaseMember {
  id: string;
  fullName: string;
  position: string;
  photoUrl: string | null;
  email: string | null;
  phone: string | null;
  /** Plain-text summary (HTML already stripped). */
  summary: string;
  slug: string | null;
}

const initials = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2);

/** Which neighbours (relative to the active member) are shown, given how many members there are. */
function offsetsFor(count: number): number[] {
  if (count >= 5) return [-2, -1, 0, 1, 2];
  if (count === 4) return [-1, 0, 1, 2];
  if (count === 3) return [-1, 0, 1];
  if (count === 2) return [0, 1];
  return [0];
}

/** Team strip: a row of tall rounded photos, the active member larger and in colour with their name, role and contact links. */
export function TeamShowcase({ members }: { members: ShowcaseMember[] }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = members.length;
  const wrap = (i: number) => ((i % count) + count) % count;

  // Auto-advance every 4s; restarts after any manual change and pauses while hovered.
  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), 4000);
    return () => clearTimeout(t);
  }, [index, count, paused]);

  return (
    <div className="tteam" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="tt-row">
        {offsetsFor(count).map((off) => {
          const m = members[wrap(index + off)];
          const active = off === 0;
          return (
            <div key={m.id} className={`tt-item${active ? " on" : ""}${Math.abs(off) === 2 ? " far" : ""}`}>
              <button type="button" className="tt-photo" onClick={() => (active && m.slug ? router.push(`/company/team/${m.slug}`) : setIndex(wrap(index + off)))} aria-label={`Show ${m.fullName}`}>
                {m.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.photoUrl} alt={m.fullName} />
                ) : (
                  <span className="tt-initials">{initials(m.fullName)}</span>
                )}
              </button>
              {active ? (
                <div className="tt-icons">
                  {m.email ? <a href={`mailto:${m.email}`} aria-label="Email" title={m.email}>✉</a> : null}
                  {m.phone ? <a href={`tel:${m.phone.replace(/\s+/g, "")}`} aria-label="Call" title={m.phone}>☎</a> : null}
                  {m.slug ? <Link href={`/company/team/${m.slug}`} aria-label="View profile" title="View profile">↗</Link> : null}
                </div>
              ) : null}
              {active && m.slug ? (
                <Link href={`/company/team/${m.slug}`} className="tt-link">
                  <div className="tt-name">{m.fullName}</div>
                  <div className="tt-role">{m.position}</div>
                </Link>
              ) : (
                <>
                  <div className="tt-name">{m.fullName}</div>
                  {active ? <div className="tt-role">{m.position}</div> : null}
                </>
              )}
            </div>
          );
        })}
      </div>
      {count > 1 ? (
        <div className="tt-dots" aria-hidden="true">
          {members.map((m, i) => <i key={m.id} className={i === index ? "on" : ""} />)}
        </div>
      ) : null}
    </div>
  );
}
