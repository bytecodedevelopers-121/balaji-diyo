/** Where partner agencies sign in: the Next.js public site's /b2b portal. Set VITE_PARTNER_PORTAL_URL per environment. */
export const PARTNER_PORTAL_URL: string = (import.meta.env.VITE_PARTNER_PORTAL_URL as string | undefined) ?? "http://localhost:3000/b2b/login";
