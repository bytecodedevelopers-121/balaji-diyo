"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  BookOpenText, CalendarClock, Contact, ChevronDown, Code2, LayoutDashboard, LifeBuoy, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ReceiptText, UserRound, Users, Wallet, Package, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { portal } from "../lib/api";
import { SessionProvider, usePortalUser } from "./session";

interface NavItem { href: string; label: string; icon: LucideIcon; needsActive?: boolean; roles?: string[] }
interface NavGroup { title?: string; items: NavItem[] }

const NAV: NavGroup[] = [
  { items: [{ href: "/b2b", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Sales",
    items: [
      { href: "/b2b/catalog", label: "Catalog", icon: Package, needsActive: true },
      { href: "/b2b/holds", label: "Holds", icon: CalendarClock, needsActive: true },
      { href: "/b2b/bookings", label: "Bookings", icon: BookOpenText, needsActive: true },
      { href: "/b2b/clients", label: "Clients", icon: Contact, needsActive: true },
      { href: "/b2b/requests", label: "Requests", icon: LifeBuoy, needsActive: true },
    ],
  },
  {
    title: "Money",
    items: [
      { href: "/b2b/wallet", label: "Wallet", icon: Wallet, needsActive: true },
      { href: "/b2b/settlements", label: "Settlements", icon: ReceiptText, needsActive: true, roles: ["AGENCY_ADMIN", "FINANCE_MANAGER"] },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/b2b/team", label: "Team", icon: Users, needsActive: true, roles: ["AGENCY_ADMIN"] },
      { href: "/b2b/developer", label: "Developer", icon: Code2, needsActive: true, roles: ["AGENCY_ADMIN"] },
    ],
  },
];

const COLLAPSED_KEY = "b2b:sidebar-collapsed";
const DESKTOP = "(min-width: 1024px)";
const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

// Storage can be blocked (private windows); the sidebar must still work without it.
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { return false; } };

function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const user = usePortalUser();
  const pathname = usePathname();
  const active = user.b2bPartnerStatus === "ACTIVE";
  const isCurrent = (href: string) => (href === "/b2b" ? pathname === "/b2b" : pathname.startsWith(href));
  const groups = NAV.map((g) => ({
    ...g,
    items: g.items.filter((n) => (!n.needsActive || active) && (!n.roles || (user.b2bRole && n.roles.includes(user.b2bRole)))),
  })).filter((g) => g.items.length > 0);

  return (
    <nav aria-label="Partner portal" data-lenis-prevent className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {groups.map((g, i) => (
        <div key={g.title ?? i}>
          {g.title && !collapsed && <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.title}</p>}
          {g.title && collapsed && i > 0 && <div className="mx-3 mb-2 border-t border-slate-200" />}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((n) => {
              const current = isCurrent(n.href);
              const Icon = n.icon;
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    onClick={onNavigate}
                    title={collapsed ? n.label : undefined}
                    aria-label={collapsed ? n.label : undefined}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg py-2 text-sm font-medium",
                      collapsed ? "justify-center px-0" : "px-3",
                      current ? "bg-(--b2b-accent)/10 text-(--b2b-accent)" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    {!collapsed && <span>{n.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/b2b" className="flex items-center gap-2" aria-label="Partner portal home">
      <Image src="/images/brand/logo.png" alt="" width={32} height={32} />
      {!collapsed && <span className="text-sm font-semibold text-slate-900">Partner portal</span>}
    </Link>
  );
}

function UserMenu() {
  const user = usePortalUser();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const role = user.b2bRole ? user.b2bRole.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-100"
      >
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-(--b2b-accent) text-sm font-semibold uppercase text-white">{user.email.charAt(0)}</span>
        <span className="hidden max-w-[14rem] truncate text-sm text-slate-700 sm:inline">{user.email}</span>
        <ChevronDown className="size-4 text-slate-400" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="truncate text-sm font-medium text-slate-900">{user.email}</p>
            {role && <p className="text-xs text-slate-500">{role}</p>}
          </div>
          <Link href="/b2b/account" role="menuitem" onClick={() => setOpen(false)} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
            <UserRound className="size-4" aria-hidden="true" />My account
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={async () => { await portal.logout(); router.replace("/b2b/login"); router.refresh(); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="size-4" aria-hidden="true" />Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const [collapsedPref, setCollapsedPref] = useState(readCollapsed);
  const [open, setOpen] = useState(false);
  // Icon-only mode is a desktop preference; the mobile drawer always shows labels.
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP).matches, () => true);
  const collapsed = collapsedPref && isDesktop;

  const toggleCollapsed = () => {
    const next = !collapsedPref;
    setCollapsedPref(next);
    try { localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0"); } catch { /* preference just isn't remembered */ }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg">Skip to content</a>

      {open && <div aria-hidden="true" className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <aside
        aria-label="Sidebar"
        // Off-screen on mobile: keep it out of the tab order until opened.
        inert={!isDesktop && !open}
        className={cn(
          "fixed left-0 top-0 z-40 flex h-screen flex-col print:hidden border-r border-slate-200 bg-white transition-all duration-300 lg:static lg:translate-x-0",
          collapsed ? "w-20" : "w-64",
          open ? "translate-x-0 shadow-xl" : "-translate-x-full",
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center border-b border-slate-200", collapsed ? "justify-center" : "px-5")}><Brand collapsed={collapsed} /></div>
        <Sidebar collapsed={collapsed} onNavigate={() => setOpen(false)} />
        <div className="hidden shrink-0 border-t border-slate-200 p-3 lg:block">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 hover:bg-slate-100 hover:text-slate-800", collapsed && "justify-center px-0")}
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden="true" /> : <><PanelLeftClose className="size-[18px]" aria-hidden="true" />Collapse</>}
          </button>
        </div>
      </aside>

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-20 flex print:hidden h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md lg:px-6">
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="flex size-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="size-[18px]" aria-hidden="true" />
          </button>
          <div className="ml-auto"><UserMenu /></div>
        </header>
        <main id="portal-main" data-lenis-prevent tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none print:overflow-visible">
          <div className="w-full max-w-[1600px] px-4 py-6 lg:px-8 print:max-w-none print:p-0">{children}</div>
        </main>
        {/* Forms that used to be popups render here as a page over the content area. */}
        <div id="portal-page-slot" data-lenis-prevent className="absolute inset-x-0 bottom-0 top-16 z-10 overflow-y-auto bg-slate-50 empty:hidden" />
      </div>
    </div>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <Shell>{children}</Shell>
    </SessionProvider>
  );
}
