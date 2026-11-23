import "server-only";
import { NextResponse } from "next/server";

/**
 * Cookies are SameSite=Lax, which already stops cross-site POSTs. As defence in depth, every state-changing
 * portal request must also carry a custom header, which a cross-site form or image can't add and a
 * cross-origin fetch can only add with a CORS preflight this app never approves.
 */
export const CSRF_HEADER = "x-b2b-csrf";

export function requireCsrfHeader(request: Request): NextResponse | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  if (request.headers.get(CSRF_HEADER) === "1") return null;
  return NextResponse.json({ status: "error", statusCode: 403, message: "Missing request header" }, { status: 403 });
}
