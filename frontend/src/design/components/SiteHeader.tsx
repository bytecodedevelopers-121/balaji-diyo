"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { tripHref } from "@/lib/trip-href";
import { CATEGORIES, CATEGORY_KEYS, type CardPackage, type Destination } from "../catalog.shared";
import { truncate } from "../format";
import { isHomePath } from "../is-home";

const ABOUT_LINKS = [
  ["/about-us", "About Us"],
  ["/company/legal-documents", "Documents"],
  ["/company/team", "Team"],
] as const;

const LINKS = [
  ["/gallery", "Gallery"],
  ["/blog", "Blog"],
] as const;

export function SiteHeader({ packages, destinations }: { packages: CardPackage[]; destinations: Pick<Destination, "slug" | "name">[] }) {
  const pathname = usePathname();
  const [solid, setSolid] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mega, setMega] = useState(false);
  const [preview, setPreview] = useState<CardPackage | undefined>(packages[0]);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // With the mobile menu open, only the menu scrolls — the page behind it stays put.
  useEffect(() => {
    if (!menu) return;
    const { overflow } = document.body.style;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [menu]);

  // Leaving the mobile layout (window resized to desktop) resets the mobile menu state.
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 1000) {
        setMenu(false);
        setMega(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Closes the mobile menu and drops focus so the hover/focus mega menu shuts after a link is chosen.
  const close = (event: MouseEvent) => {
    if (!(event.target as Element).closest("a:not(.ddt)")) return;
    setMenu(false);
    setMega(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  // On mobile the Destinations list starts expanded whenever the menu is opened.
  const toggleMenu = () => {
    const next = !menu;
    setMenu(next);
    setMega(next && window.innerWidth <= 1000);
  };

  const on = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? "on" : undefined);

  return (
    <header id="site-header" className={`${solid ? "nav solid" : "nav"}${menu ? " menu-open" : ""}`}>
      <div className="wrap in">
        <Link className="brand brandfull" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="bf-n" src="/design/logo-t2.png" alt="Balaji Diyo Tours and Travels - Nepal DMC | B2B Deal" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="bf-h" src="/design/logo-hero.png" alt="" />
        </Link>
        <nav className={menu ? "links open" : "links"} onClick={close}>
          <Link href="/" className={isHomePath(pathname) ? "on" : undefined}>Home</Link>
          <div className={mega ? "dd open" : "dd"}>
            <Link
              href="/destinations"
              className={on("/destinations") ? "ddt on" : "ddt"}
              aria-haspopup="true"
              onClick={(e) => {
                if (window.innerWidth <= 1000) {
                  e.preventDefault();
                  setMega((v) => !v);
                }
              }}
            >
              Destinations
            </Link>
            <div className="mega">
              {CATEGORY_KEYS.map((key) => {
                const list = packages.filter((p) => p.categories.includes(key));
                return (
                  <div key={key}>
                    <h5>{CATEGORIES[key].name}<em>{list.length} journeys</em></h5>
                    {list.slice(0, 8).map((p) => (
                      <Link key={p.id} className={preview?.id === p.id ? "pl cur" : "pl"} href={tripHref(p.slug)} onMouseEnter={() => setPreview(p)}>
                        {p.title}
                        <small>{p.days} {p.durationType}</small>
                      </Link>
                    ))}
                    <Link className="all" href={CATEGORIES[key].path}>See all {CATEGORIES[key].name.toLowerCase()}</Link>
                  </div>
                );
              })}
              <aside className="mpv">
                {preview ? (
                  <>
                    <div className="im">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {preview.image ? <img src={preview.image} alt="" loading="lazy" /> : null}
                    </div>
                    <div className="tx">
                      <div className="k">{preview.region}</div>
                      <h6>{preview.title}</h6>
                      <p>{truncate(preview.summary, 120)}</p>
                    </div>
                    <div className="row tx">
                      <span>{preview.days} {preview.durationType}</span>
                      {preview.price ? <b>US${preview.price.toLocaleString("en-US")}</b> : null}
                    </div>
                    <div className="row tx" style={{ border: 0, padding: 0, margin: 0 }}>
                      <Link href={tripHref(preview.slug)}>View this package →</Link>
                    </div>
                  </>
                ) : null}
              </aside>
              <div className="mfoot">
                <b>By destination</b>
                {destinations.map((d) => <Link key={d.slug} href={`/destinations/${d.slug}`}>{d.name}</Link>)}
                <Link href="/packages" style={{ marginLeft: "auto", color: "var(--red)", fontWeight: 700, border: 0 }}>
                  All {packages.length} packages →
                </Link>
              </div>
            </div>
          </div>
          <div className="dd2">
            <Link href="/about-us" className={ABOUT_LINKS.some(([href]) => on(href)) ? "on" : undefined}>About Us</Link>
            <div className="sub">
              {ABOUT_LINKS.map(([href, label]) => <Link key={href} href={href} className={on(href)}>{label}</Link>)}
            </div>
          </div>
          {LINKS.map(([href, label]) => <Link key={href} href={href} className={on(href)}>{label}</Link>)}
          <Link className="btn sm" href="/contact">Contact</Link>
        </nav>
        <button className="burger" type="button" aria-label="Menu" aria-expanded={menu} onClick={toggleMenu}>{menu ? "✕" : "☰"}</button>
      </div>
    </header>
  );
}
