"use client";

import { useState } from "react";

import { Icon } from "@/components/app-shell";
import { menuChanged } from "@/components/menu-badge";

type SaveState = "idle" | "busy" | "error";

/**
 * Saves and removals made since the page loaded, by listing. Cards are removed and redrawn as someone searches or
 * filters, so without this a listing saved a moment ago would look unsaved again.
 */
const changed = new Map<string, string | null>();
export function rememberSaved(opportunityId: string, savedId: string | null): void { changed.set(opportunityId, savedId); menuChanged(); }

/** Bookmark on a card. `savedId` is the person's existing save, if any; tapping again removes it. */
export function SaveButton({ opportunityId, savedId = null }: { opportunityId: string; savedId?: string | null }): React.JSX.Element {
  const [current, setCurrent] = useState<string | null>(() => changed.has(opportunityId) ? changed.get(opportunityId)! : savedId);
  const [state, setState] = useState<SaveState>("idle");
  const saved = current !== null;

  async function toggle(): Promise<void> {
    if (state === "busy") return;
    setState("busy");
    try {
      const response = saved
        ? await fetch(`/api/v1/saved/${encodeURIComponent(current)}`, { method: "DELETE" })
        : await fetch("/api/v1/saved", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opportunityId }) });
      if (!response.ok) { setState("error"); return; }
      const next = saved ? null : ((await response.json()) as { data: { id: string } }).data.id;
      rememberSaved(opportunityId, next);
      setCurrent(next);
      setState("idle");
    } catch { setState("error"); }
  }

  const label = state === "busy" ? "Please wait…" : state === "error" ? "That did not work, try again" : saved ? "Saved. Tap to remove" : "Save opportunity";
  return <button type="button" className="icon-button raise" aria-label={label} title={label} disabled={state === "busy"} aria-pressed={saved} onClick={toggle}>
    <Icon name={state === "error" ? "alert" : saved ? "check" : "bookmark"} size={20} />
  </button>;
}
