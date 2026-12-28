"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/Toast/toast";

export interface FieldError { field: string; message: string }
export class PortalApiError extends Error {
  constructor(message: string, public status: number, public fieldErrors?: FieldError[]) { super(message); }
  /** Message plus per-field detail for validation failures. */
  get detailed(): string {
    return this.fieldErrors?.length ? `${this.message}: ${this.fieldErrors.map((f) => `${f.field || "form"} (${f.message})`).join("; ")}` : this.message;
  }
}

interface Envelope<T> { data: T; message?: string; errors?: FieldError[] }
export interface Page<T> { items: T[]; meta: { currentPage: number; perPage: number; total: number; totalPages: number } }

const CSRF = { "x-b2b-csrf": "1" };
let redirecting = false;

function toLogin() {
  if (redirecting || typeof window === "undefined" || window.location.pathname.startsWith("/b2b/login")) return;
  redirecting = true;
  // Full navigation on purpose: a 401 means the session is gone, so drop all client state with it.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/b2b/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
}

/** Must match the backend's PASSWORD_CHANGE_REQUIRED_MESSAGE (jwt.guard.ts). */
const PASSWORD_CHANGE_REQUIRED = "Choose a new password to continue";
export const CHANGE_PASSWORD_PATH = "/b2b/change-password";

/** Sends a user still on a temporary password to the set-password screen, keeping where they were going. */
export function toPasswordChange() {
  if (redirecting || typeof window === "undefined" || window.location.pathname.startsWith(CHANGE_PASSWORD_PATH)) return;
  redirecting = true;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(path, { ...init, credentials: "same-origin", headers: { ...CSRF, ...(init.headers as Record<string, string> | undefined) } });
  if (res.status === 401 && !path.startsWith("/b2b/api/auth/login")) toLogin();
  if (res.status === 403) {
    const body = (await res.clone().json().catch(() => null)) as { message?: string } | null;
    if (body?.message === PASSWORD_CHANGE_REQUIRED) toPasswordChange();
  }
  return res;
}

async function parse<T>(res: Response): Promise<Envelope<T>> {
  const body = (await res.json().catch(() => null)) as (Envelope<T> & { message?: string }) | null;
  if (!res.ok) throw new PortalApiError(body?.message ?? "Something went wrong. Please try again.", res.status, body?.errors);
  return body as Envelope<T>;
}

/** Types the browser may render from our origin; any other upload is saved to disk instead of opened. */
const VIEWABLE = /^(application\/pdf|image\/(jpeg|png|webp))\b/;

const makeClient = (base: string) => ({
  get: async <T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> => {
    const qs = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString() : "";
    return (await parse<T>(await request(`${base}/${path}${qs ? `?${qs}` : ""}`))).data;
  },
  send: async <T>(method: "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> => {
    const res = await request(`${base}/${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return (await parse<T>(res)).data;
  },
  upload: async <T>(path: string, form: FormData): Promise<T> => (await parse<T>(await request(`${base}/${path}`, { method: "POST", body: form }))).data,
  download: async (path: string, params: Record<string, string>, filename: string): Promise<void> => {
    const res = await request(`${base}/${path}?${new URLSearchParams(params)}`);
    if (!res.ok) throw new PortalApiError("Download failed", res.status);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  },
  /** Fetches a protected file with the session cookie and opens it in a new tab (or downloads it if it can't be shown). */
  openFile: async (path: string): Promise<void> => {
    const res = await request(`${base}/${path}`);
    if (!res.ok) throw new PortalApiError("Could not open the file", res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (VIEWABLE.test(blob.type)) window.open(url, "_blank", "noopener");
    else {
      const a = document.createElement("a");
      a.href = url; a.download = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "document"; a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
});

/** Calls the Express API through the portal proxy: `portal.get("dues")` → GET /api/b2b/dues. */
export const portal = {
  ...makeClient("/b2b/api/partner"),
  session: async <T>(): Promise<T> => {
    const res = await request("/b2b/api/auth/me");
    return (await parse<T>(res)).data;
  },
  login: async (email: string, password: string) => parse<{ user: { mustChangePassword?: boolean } }>(await request("/b2b/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })),
  logout: async () => { await request("/b2b/api/auth/logout", { method: "POST" }).catch(() => undefined); },
};

/** The signed-in user's own profile and password, through `/b2b/api/account/*`. */
export const account = {
  get: async <T>(path: string): Promise<T> => (await parse<T>(await request(`/b2b/api/account/${path}`))).data,
  patch: async <T>(path: string, body: unknown): Promise<T> =>
    (await parse<T>(await request(`/b2b/api/account/${path}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }))).data,
};

export const errorMessage = (e: unknown): string => (e instanceof PortalApiError ? e.detailed : e instanceof Error ? e.message : "Something went wrong");

export interface QueryState<T> { data: T | undefined; error: string | null; loading: boolean; reload: () => void }

/** Minimal data hook: fetches on mount and whenever `key` changes; `reload()` refetches. Pass `null` to skip. */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>, options: { refetchMs?: number } = {}): QueryState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(key !== null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  useEffect(() => { fetcherRef.current = fetcher; });

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    const run = (initial: boolean) => {
      if (initial) setLoading(true);
      fetcherRef.current().then(
        (d) => { if (!cancelled) { setData(d); setError(null); setLoading(false); } },
        (e: unknown) => { if (!cancelled) { setError(errorMessage(e)); setLoading(false); } },
      );
    };
    run(true);
    const id = options.refetchMs ? setInterval(() => run(false), options.refetchMs) : null;
    return () => { cancelled = true; if (id) clearInterval(id); };
  }, [key, tick, options.refetchMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

/**
 * Wraps an async action with pending/error state. `run` resolves to the result, or undefined if it failed.
 * `run` is referentially stable (it always calls the latest `fn`), so it is safe in effect dependency lists.
 */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>, opts: { success?: string } = {}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  const successRef = useRef(opts.success);
  useEffect(() => { fnRef.current = fn; successRef.current = opts.success; });

  const run = useCallback(async (...args: A): Promise<R | undefined> => {
    setPending(true); setError(null);
    try {
      const r = await fnRef.current(...args);
      if (successRef.current) toast.success(successRef.current);
      return r;
    } catch (e) {
      setError(errorMessage(e));
      return undefined;
    } finally { setPending(false); }
  }, []);
  const clearError = useCallback(() => setError(null), []);
  return { run, pending, error, clearError };
}
