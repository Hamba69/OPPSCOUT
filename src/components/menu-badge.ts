"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const CHANGED = "oppscout:menu-changed";
/** Moving between pages asks again at most this often. */
const FRESH_MS = 60_000;

/** Call after a save, a removal or "Mark as applied", so the number in the menu is right at once. */
export function menuChanged(): void { window.dispatchEvent(new Event(CHANGED)); }

/** The number for one side's menu. Zero while loading or if it cannot be read: a badge is never worth an error. */
export function useMenuCount(side: "seeker" | "publisher"): number {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const askedAt = useRef(0);
  /** Only the newest answer counts, and changing page while it is on its way must not lose it. */
  const latest = useRef(0);

  useEffect(() => {
    const load = (): void => {
      askedAt.current = Date.now();
      const request = ++latest.current;
      void fetch(`/api/v1/menu?side=${side}`, { cache: "no-store" })
        .then(async (response) => response.ok ? (await response.json() as { data?: { count?: number } }).data?.count ?? 0 : 0)
        .then((next) => { if (request === latest.current) setCount(next); })
        .catch(() => undefined);
    };
    if (Date.now() - askedAt.current > FRESH_MS) load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [side, pathname]);

  return count;
}
