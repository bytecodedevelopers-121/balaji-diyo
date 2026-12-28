import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

type Patch = Record<string, string | number | null | undefined>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * List filters kept in the URL, so a filtered view survives a reload, the back button and being shared.
 * Changing any filter goes back to page 1 unless the patch sets the page itself.
 */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams();
  const get = (key: string): string => params.get(key) ?? "";
  /** A date from the URL, or the fallback when it isn't one. */
  const getDay = (key: string, fallback = ""): string => (DAY.test(get(key)) && !Number.isNaN(Date.parse(get(key))) ? get(key) : fallback);
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const set = useCallback((patch: Patch) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (!("page" in patch)) next.delete("page");
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "" || (k === "page" && v === 1)) next.delete(k);
        else next.set(k, String(v));
      }
      return next;
    }, { replace: true });
  }, [setParams]);
  return { get, getDay, page, set };
}
