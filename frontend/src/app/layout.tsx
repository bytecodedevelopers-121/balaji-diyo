import type { Metadata } from "next";
import "./globals.css";
import { SiteShell } from "@/design/components/SiteShell";
import { SiteHeader } from "@/design/components/SiteHeader";
import { SiteFooter } from "@/design/components/SiteFooter";
import { getCatalog, getDestinations } from "@/design/catalog";
import { ScrollRestoration } from "@/components/layout/ScrollRestoration";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { WhatsAppButton } from "@/components/ui/WhatsAppButton";
import { ScrollToTopButton } from "@/components/ui/ScrollToTopButton";
import { getSiteSettings } from "@/features/site-settings/api/get-site-settings";
import { siteConfig } from "@/config/site";
import { publicEnv } from "@/lib/env";
import { buildMetadata } from "@/lib/seo/metadata";
import { devanagari, playfairDisplay, poppins, raleway } from "@/lib/fonts";
import { Toaster } from "@/components/ui/Toast/Toaster";
import {
  organizationJsonLd,
  serializeJsonLd,
  websiteJsonLd,
} from "@/lib/seo/structured-data";

export const metadata: Metadata = {
  ...buildMetadata({
    title: siteConfig.name,
    description: siteConfig.description,
    path: "/",
  }),
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  metadataBase: new URL(siteConfig.url),
  manifest: "/site.webmanifest",
  // Same favicon set as the admin panel (frontend-admin/public/*, its own
  // index.html <link> tags) — the real brand mark (the same mountain-peak
  // mark as components/ui/Logo.tsx's logo-mark.svg), not the placeholder
  // dark-square "B" this file used before (app/icon.svg + public/icons/
  // icon.svg, both removed 2026-08-26 now that real assets exist).
  // Balaji Diyo circular logo. The `?v=3` query busts browsers' sticky
  // favicon cache after the swap — bump it when the icon changes again.
  icons: {
    icon: [
      { url: "/favicon.ico?v=3", sizes: "any" },
      { url: "/favicon-16x16.png?v=3", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/android-chrome-192x192.png?v=3", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" }],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [packages, settings] = await Promise.all([getCatalog(), getSiteSettings()]);

  const destinations = await getDestinations(packages);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${raleway.variable} ${poppins.variable} ${playfairDisplay.variable} ${devanagari.variable}`}
    >
      <head>
        {/* Photos from the API's /files/public/** host are rendered via
            next/image, which fetches them server-side through
            /_next/image (same origin as the page), so the browser no
            longer needs a separate connection to the API host for them.
            This preconnect only still helps the remaining plain <img>
            tags that point there directly; drop it once those are all
            migrated. No `crossOrigin` — that would negotiate a separate
            CORS connection Chrome wouldn't reuse for plain image
            requests. */}
        <link rel="preconnect" href={new URL(publicEnv.NEXT_PUBLIC_API_URL).origin} />
      </head>
      <body className="flex min-h-screen flex-col bg-site-bg font-sans text-neutral-900 antialiased">
        <ScrollRestoration />
        {/* Root-level structured data. Page-specific JSON-LD (e.g. a trip's
            TouristTrip schema) belongs in that route's own page.tsx. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(organizationJsonLd()),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(websiteJsonLd()),
          }}
        />
        <SiteShell
          header={<SiteHeader packages={packages} destinations={destinations.map(({ slug, name }) => ({ slug, name }))} />}
          footer={<SiteFooter socialLinks={settings.socialLinks} />}
          floating={
            <>
              <WhatsAppButton />
              <ScrollToTopButton />
            </>
          }
        >
          {children}
        </SiteShell>
        <Toaster />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
