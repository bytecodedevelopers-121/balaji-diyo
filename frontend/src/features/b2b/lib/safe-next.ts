/** Only same-site /b2b paths are honoured as a post-login destination (no open redirects). */
export const safeNext = (raw: string | null): string =>
  raw && /^\/b2b(\/[A-Za-z0-9._~\-/?=&%]*)?$/.test(raw) && !raw.startsWith("//") ? raw : "/b2b";
