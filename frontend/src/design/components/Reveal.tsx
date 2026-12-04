"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface RevealProps {
  className?: string;
  style?: CSSProperties;
  /** Renders a link instead of a block. */
  href?: string;
  as?: "div" | "article";
  children: ReactNode;
}

/**
 * The template's scroll reveal (`.rv` → `.rv.in`). The class is React state on purpose: adding it to the
 * DOM from outside can happen before this part of the page has hydrated, which causes a hydration mismatch.
 */
export function Reveal({ className, style, href, as: Tag = "div", children }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // No ratio threshold: a very tall block (a long legal text) could never reach one.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setShown(true);
        observer.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const setRef = (el: HTMLElement | null) => {
    ref.current = el;
  };
  const classes = [className, "rv", shown && "in"].filter(Boolean).join(" ");

  return href ? (
    <Link ref={setRef} href={href} className={classes} style={style}>{children}</Link>
  ) : (
    <Tag ref={setRef} className={classes} style={style}>{children}</Tag>
  );
}
