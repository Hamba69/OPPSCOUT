"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/app-shell";
import { organizationInitials } from "@/components/score-first-card";
import { matchesSearch } from "@/lib/text-search";

export interface SavedListItem {
  id: string;
  opportunityId: string;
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
 * Saved: the shortlist, soonest deadline first. The search appears once the list is long.
 */
export function SavedList({ items }: { items: SavedListItem[] }): React.JSX.Element {
  const [query, setQuery] = useState("");
  const visible = items.filter((item) => matchesSearch(query, `${item.title} ${item.organization} ${item.category}`));

  return <>
    {items.length > SEARCH_FROM && <label className="search-pill !max-w-[26.25rem]">
      <Icon name="search" className="shrink-0 text-navy" />
      <span className="sr-only">Search your saved opportunities</span>
      <input type="search" placeholder="Search by title or organization" value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>}

    <section aria-label="Saved opportunities" className="flex flex-col gap-4">
      <p className="sr-only" role="status">{visible.length} shown</p>
      {visible.length
        ? <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => <article key={item.id} className="opp-card">
                <span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#5B6576]">{item.category}</span>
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
              </article>)}
          </div>
        : <div className="surface text-center">
            <h2 className="text-lg font-bold text-ink">Nothing matches that search</h2>
            <p className="mt-2 text-sm text-navy">Try a different word.</p>
          </div>}
    </section>
  </>;
}
