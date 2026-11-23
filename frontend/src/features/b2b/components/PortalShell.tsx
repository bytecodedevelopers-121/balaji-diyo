"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { portal } from "../lib/api";
import { Btn } from "./ui";
import { SessionProvider, usePortalUser } from "./session";

interface NavItem { href: string; label: string; needsActive?: boolean; roles?: string[] }
const NAV: NavItem[] = [
  { href: "/b2b", label: "Dashboard" },
  { href: "/b2b/catalog", label: "Catalog", needsActive: true },
  { href: "/b2b/holds", label: "Holds", needsActive: true },
  { href: "/b2b/bookings", label: "Bookings", needsActive: true },
  { href: "/b2b/wallet", label: "Wallet", needsActive: true },
  { href: "/b2b/settlements", label: "Settlements", needsActive: true, roles: ["AGENCY_ADMIN", "FINANCE_MANAGER"] },
  { href: "/b2b/requests", label: "Requests", needsActive: true },
  { href: "/b2b/team", label: "Team", needsActive: true, roles: ["AGENCY_ADMIN"] },
  { href: "/b2b/developer", label: "Developer", needsActive: true, roles: ["AGENCY_ADMIN"] },
];

function Header() {
  const user = usePortalUser();
  const pathname = usePathname();
  const router = useRouter();
  const active = user.b2bPartnerStatus === "ACTIVE";
  const items = NAV.filter((n) => (!n.needsActive || active) && (!n.roles || (user.b2bRole && n.roles.includes(user.b2bRole))));
  const isCurrent = (href: string) => (href === "/b2b" ? pathname === "/b2b" : pathname.startsWith(href));

  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/b2b" className="flex items-center gap-2"><Image src="/images/brand/logo.png" alt="" width={32} height={32} /><span className="text-sm font-semibold text-neutral-900">Partner portal</span></Link>
          <nav aria-label="Partner portal" className="flex flex-wrap items-center gap-1">
            {items.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isCurrent(n.href) ? "page" : undefined} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", isCurrent(n.href) ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100")}>{n.label}</Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-neutral-500 sm:inline">{user.email}</span>
          <Btn variant="outline" size="sm" onClick={async () => { await portal.logout(); router.replace("/b2b/login"); router.refresh(); }}>Sign out</Btn>
        </div>
      </div>
    </header>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </SessionProvider>
  );
}
