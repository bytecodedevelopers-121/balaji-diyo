let warned = false;

/** Origin of the partner portal (the Next.js site that serves /b2b), without a trailing slash.
 *  B2B_PORTAL_URL wins; otherwise the portal is assumed to live on the public site (PUBLIC_SITE_URL),
 *  which is where it is deployed today. Links built from a localhost origin cannot be opened by a partner,
 *  so in production that is logged loudly instead of failing silently. */
export function b2bPortalOrigin(): string {
  const origin = (process.env.B2B_PORTAL_URL || process.env.PUBLIC_SITE_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
  if (!warned && process.env.NODE_ENV === 'production') {
    try {
      const host = new URL(origin).hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        warned = true;
        console.error(`B2B portal links point to ${origin}. Set B2B_PORTAL_URL (or PUBLIC_SITE_URL) to the partner portal's public origin.`);
      }
    } catch {
      warned = true;
      console.error(`B2B_PORTAL_URL/PUBLIC_SITE_URL is not a valid URL: ${origin}`);
    }
  }
  return origin;
}

/** Absolute URL of a partner-portal page, e.g. b2bPortalLink('/b2b/login'). */
export function b2bPortalLink(path: string): string {
  return `${b2bPortalOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}
