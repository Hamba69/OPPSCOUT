"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/app-shell";
import { menuChanged } from "@/components/menu-badge";
import { organizationInitials } from "@/components/score-first-card";
import { matchesSearch } from "@/lib/text-search";

export interface SavedListItem {
  id: string;
  opportunityId: string;
  status: "saved" | "applied" | "expired";
  category: string;
  organization: string;
  title: string;
  /** Worked out on the server, so the date reads the same in every time zone. */
  deadlineLabel: string;
  urgent: boolean;
}

/** A shorter list than this fits on a screen or two, so it needs no search box. */
const SEARCH_FROM = 5;

/**
 * Saved: the shortlist, soonest deadline first, with an "Applied" tick on each card. The All / Applied chips
 * appear once something is ticked, and the search once the list is long.
 */
export function SavedList({ items: initial }: { items: SavedListItem[] }): React.JSX.Element {
  const [items, setItems] = useState(initial);
  const [appliedOnly, setAppliedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const needle = query.trim();
  const visible = items.filter((item) => (!appliedOnly || item.status === "applied")
    && matchesSearch(query, `${item.title} ${item.organization} ${item.category}`));

  async function toggleApplied(item: SavedListItem): Promise<void> {
    const next = item.status === "applied" ? "saved" : "applied";
    setError("");
    setBusy(item.id);
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: next } : entry));
    try {
      const response = await fetch(`/api/v1/saved/${encodeURIComponent(item.id)}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: next }) });
      if (!response.ok) throw new Error();
      menuChanged();
    } catch {
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: item.status } : entry));
      setError("We couldn't update that. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return <>
    {(appliedOnly || items.some((item) => item.status === "applied")) && <div role="group" aria-label="Filter saved opportunities" className="chip-row">
      <button type="button" className="chip" aria-pressed={!appliedOnly} onClick={() => setAppliedOnly(false)}>All</button>
      <button type="button" className="chip" aria-pressed={appliedOnly} onClick={() => setAppliedOnly(true)}>Applied</button>
    </div>}

    {items.length > SEARCH_FROM && <label className="search-pill !max-w-[26.25rem]">
      <Icon name="search" className="shrink-0 text-navy" />
      <span className="sr-only">Search your saved opportunities</span>
      <input type="search" placeholder="Search by title or organization" value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>}

    {error && <p role="alert" className="text-sm font-semibold text-[#B3261E]">{error}</p>}

    <section aria-label="Saved opportunities" className="flex flex-col gap-4">
      <p className="sr-only" role="status">{visible.length} shown</p>
      {visible.length
        ? <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => {
              const isApplied = item.status === "applied";
              return <article key={item.id} className="opp-card">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#5B6576]">{item.category}</span>
                  <label className={`status-pill !normal-case relative z-10 cursor-pointer select-none ${isApplied ? "is-applied" : "is-unticked"} has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-amber/40`}>
                    <input type="checkbox" className="sr-only" checked={isApplied} disabled={busy === item.id} onChange={() => void toggleApplied(item)} aria-label={`Applied to ${item.title}`} />
                    <span aria-hidden="true" className={`flex size-3.5 items-center justify-center rounded-[4px] border-[1.5px] ${isApplied ? "border-[#145347] bg-[#145347] text-white" : "border-ink/35 bg-white"}`}>{isApplied ? <Icon name="check" size={11} strokeWidth={3} /> : null}</span>
                    {isApplied ? "Applied" : "Mark as applied"}
                  </label>
                </div>
                <div className="flex min-h-0 flex-1 items-start gap-3">
                  <span className="org-mark" aria-hidden="true">{organizationInitials(item.organization)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="clamp-1 text-xs font-semibold text-navy">{item.organization}</p>
                    <h2 className="clamp-2 mt-1 text-base font-bold leading-snug text-ink"><Link className="stretch focus-visible:underline" href={`/opportunity/${item.opportunityId}`}>{item.title}</Link></h2>
                  </div>
                </div>
                <div className="opp-card-foot">
                  <span className={item.urgent ? "deadline-urgent !mt-0" : "font-semibold"}>{item.deadlineLabel}</span>
                </div>
              </article>;
            })}
          </div>
        : <div className="surface text-center">
            <h2 className="text-lg font-bold text-ink">{needle ? "Nothing matches that search" : "No applications marked yet"}</h2>
            <p className="mt-2 text-sm text-navy">{needle ? "Try a different word." : "Tap “Mark as applied” on a saved opportunity to keep track of it here."}</p>
          </div>}
    </section>
  </>;
}
