"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/app-shell";
import { organizationInitials } from "@/components/score-first-card";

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

type Filter = "all" | "saved" | "applied";

/** Saved > the shortlist, soonest deadline first, with All / Saved / Applied chips. */
export function SavedList({ items }: { items: SavedListItem[] }): React.JSX.Element {
  const [filter, setFilter] = useState<Filter>("all");
  const count = (value: Filter): number => value === "all" ? items.length : items.filter((item) => item.status === value).length;
  const visible = filter === "all" ? items : items.filter((item) => item.status === filter);
  const chips: [Filter, string][] = [["all", "All"], ["saved", "Saved"], ["applied", "Applied"]];

  return <>
    <div role="group" aria-label="Filter saved opportunities" className="chip-row">
      {chips.map(([value, label]) => <button key={value} type="button" className="chip" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label} {count(value)}</button>)}
    </div>
    <section aria-label="Saved opportunities" className="flex flex-col gap-4">
      <p className="sr-only" role="status">{visible.length} shown</p>
      {visible.length
        ? <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => <article key={item.id} className="opp-card">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[.16em] text-[#8A6400]">{item.category}</span>
                <span className={`status-pill ${item.status === "applied" ? "is-applied" : ""}`}>
                  <Icon name={item.status === "applied" ? "check" : "bookmark"} size={13} strokeWidth={2.4} />{item.status}
                </span>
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
                <span aria-hidden="true" className="font-semibold">View details</span>
              </div>
            </article>)}
          </div>
        : <div className="surface text-center"><h2 className="text-lg font-bold text-ink">Nothing here yet</h2><p className="mt-2 text-sm text-navy">Tap All to see everything you&apos;ve saved.</p></div>}
    </section>
  </>;
}
