"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isHomePath } from "../is-home";
import { Effects } from "./Effects";

/**
 * Wraps the public site in the design template's scope (`.tpl`, see app/template.css).
 * The partner portal (/b2b) has its own shell and gets none of the public chrome.
 */
export function SiteShell({ header, footer, floating, children }: { header: ReactNode; footer: ReactNode; floating: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/b2b" || pathname.startsWith("/b2b/")) return children;
  return (
    <>
      <div className={isHomePath(pathname) ? "tpl on-home flex-1" : "tpl flex-1"}>
        {header}
        <main id="app">{children}</main>
        {footer}
      </div>
      {floating}
      <Effects />
    </>
  );
}
