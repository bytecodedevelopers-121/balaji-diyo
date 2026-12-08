import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, REFRESH_COOKIE, accessCookieOptions, backendUrl, refreshAccessToken } from "./session";
import { requireCsrfHeader } from "./csrf";

// Only these backend areas are reachable from the browser through the portal.
const PUBLIC_PATHS = new Set(["auth/reset-password"]);
const PASS_HEADERS = ["content-type", "content-disposition", "cache-control", "x-export-truncated", "retry-after"];

/** Which backend area a proxy route reaches and, optionally, exactly which `path → methods` it may call. */
export interface ProxyScope { base: string; allow?: Record<string, readonly string[]>; /** GET-only path prefixes outside `base`, e.g. read-only lookups. Value is the backend path prefix. */ lookups?: Record<string, string>; /** Single-method rewrites to backend paths outside `base`; `$1` is the captured id. */ rewrites?: { pattern: RegExp; method: string; to: string }[] }
export const PARTNER_SCOPE: ProxyScope = { base: "/b2b" };
/** Internal-staff operations: the B2B admin API plus read-only package/departure lookups. The backend still enforces each permission. */
export const STAFF_SCOPE: ProxyScope = { base: "/admin/b2b", lookups: { "lookup/packages": "/packages", "lookup/departures": "/departures" }, rewrites: [{ pattern: /^departure-capacity\/([A-Za-z0-9_-]+)$/, method: "PATCH", to: "/admin/departures/$1/capacity" }] };
/** The signed-in user's own profile and password only — never another user's. */
export const ACCOUNT_SCOPE: ProxyScope = { base: "/users/me", allow: { profile: ["GET", "PATCH"], password: ["PATCH"] } };

/**
 * Forwards a portal request to the Express API as `/b2b/<path>`, attaching the bearer token from the
 * httpOnly cookie. If the access token has expired it is refreshed once (and the new cookie is set on the
 * response). The backend remains the authority on tenancy and roles — the partner id comes from the token.
 */
export async function proxyToBackend(request: Request, segments: string[], scope: ProxyScope = PARTNER_SCOPE): Promise<Response> {
  const blocked = requireCsrfHeader(request);
  if (blocked) return blocked;

  const path = segments.join("/");
  if (segments.some((s) => s === ".." || s === "." || s.includes("\\") || s.length === 0)) {
    return NextResponse.json({ status: "error", statusCode: 400, message: "Bad path" }, { status: 400 });
  }
  if (scope.allow && !scope.allow[path]?.includes(request.method)) {
    return NextResponse.json({ status: "error", statusCode: 404, message: "Not found" }, { status: 404 });
  }
  const url = new URL(request.url);
  const lookup = scope.lookups?.[path];
  if (scope.lookups && path.startsWith("lookup/") && (!lookup || request.method !== "GET")) {
    return NextResponse.json({ status: "error", statusCode: 404, message: "Not found" }, { status: 404 });
  }
  const rewrite = scope.rewrites?.map((r) => ({ r, m: r.pattern.exec(path) })).find((x) => x.m);
  if (rewrite && rewrite.r.method !== request.method) return NextResponse.json({ status: "error", statusCode: 404, message: "Not found" }, { status: 404 });
  const target = backendUrl(rewrite?.m ? `${rewrite.r.to.replace("$1", rewrite.m[1] as string)}${url.search}` : lookup ? `${lookup}${url.search}` : `${scope.base}/${path}${url.search}`);
  const isPublic = PUBLIC_PATHS.has(path);

  const jar = await cookies();
  let token = jar.get(ACCESS_COOKIE)?.value;
  let refreshed: string | null = null;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;

  if (!token && !isPublic) {
    refreshed = await refreshAccessToken(refreshToken);
    token = refreshed ?? undefined;
    if (!token) return NextResponse.json({ status: "error", statusCode: 401, message: "Please sign in" }, { status: 401 });
  }

  // Buffered so the request can be replayed after a token refresh (uploads are capped at 5 × 10 MB by the API).
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;
  const contentType = request.headers.get("content-type");

  const send = (bearer: string | undefined) =>
    fetch(target, {
      method: request.method,
      headers: { Accept: "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), ...(contentType ? { "Content-Type": contentType } : {}) },
      body,
      cache: "no-store",
      redirect: "manual",
    });

  let upstream = await send(token);
  if (upstream.status === 401 && !isPublic && !refreshed) {
    refreshed = await refreshAccessToken(refreshToken);
    if (refreshed) upstream = await send(refreshed);
  }

  const headers = new Headers();
  for (const h of PASS_HEADERS) { const v = upstream.headers.get(h); if (v) headers.set(h, v); }
  headers.set("Cache-Control", "private, no-store");
  const res = new NextResponse(upstream.body, { status: upstream.status, headers });
  if (refreshed && upstream.status !== 401) res.cookies.set(ACCESS_COOKIE, refreshed, accessCookieOptions());
  return res;
}
