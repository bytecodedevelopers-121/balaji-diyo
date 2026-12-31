import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), has: (k: string) => jar.has(k) }) }));

const fetchMock = vi.fn();
const headersOf = (i: number) => new Headers((fetchMock.mock.calls[i]?.[1] as RequestInit).headers);

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("PORTAL_PROXY_SECRET", "s3cret");
  vi.stubGlobal("fetch", fetchMock.mockReset());
  jar.clear();
  jar.set("b2b_at", "access").set("b2b_rt", "refresh");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("partner portal session", () => {
  it("hands both tokens to the API on sign-out and clears the cookies", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    const { POST } = await import("@/app/b2b/api/auth/logout/route");
    const res = await POST(new Request("http://localhost/b2b/api/auth/logout", { method: "POST", headers: { "x-b2b-csrf": "1" } }));
    expect(headersOf(0).get("authorization")).toBe("Bearer access");
    expect(headersOf(0).get("cookie")).toBe("refreshToken=refresh");
    expect(res.headers.getSetCookie().filter((c) => /Max-Age=0/i.test(c))).toHaveLength(2);
  });

  it("sends the connecting address, not the one the visitor claims", async () => {
    fetchMock.mockResolvedValue(new Response("{}"));
    const { proxyToBackend } = await import("./proxy");
    await proxyToBackend(new Request("http://localhost/b2b/api/partner/dues", { headers: { "x-forwarded-for": "6.6.6.6", "x-real-ip": "203.0.113.7" } }), ["dues"]);
    expect(headersOf(0).get("x-portal-client-ip")).toBe("203.0.113.7");
    expect(headersOf(0).get("x-portal-secret")).toBe("s3cret");
  });

  it("never lets a shared cache keep the signed-in user", async () => {
    fetchMock.mockResolvedValue(Response.json({ data: { b2bPartnerId: "p1" } }));
    const { GET } = await import("@/app/b2b/api/auth/me/route");
    expect((await GET()).headers.get("cache-control")).toBe("private, no-store");
  });
});
