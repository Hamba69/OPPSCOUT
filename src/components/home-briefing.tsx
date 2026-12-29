import Link from "next/link";

import { Icon } from "@/components/app-shell";
import { SaveButton } from "@/components/save-button";
import { organizationInitials } from "@/components/score-first-card";
import type { ClosingItem, MostMatchedRow } from "@/lib/home-briefing";
import { choiceLabel } from "@/services/profile/choices";
import type { ProfileNudge } from "@/services/profile/nudge";

/**
 * The orb, radiating soft halos of light like the landing page. At rest one slow halo; while matching runs
 * the orb turns and the halos come twice as often.
 */
export function BriefingOrb({ working = false }: { working?: boolean }): React.JSX.Element {
  return <div className={`briefing-orb ${working ? "is-working" : ""}`} aria-hidden="true">
    <span className="orb-halo" />
    {working && <span className="orb-halo orb-halo-late" />}
    <span className={`orb ${working ? "orb-working" : ""}`} />
  </div>;
}

/**
 * First card on the Matches home: date, greeting and one button. The button opens today's matches
 * (/feed/all); the matching itself runs while that page loads, and its loading screen shows the progress.
 */
export function TodayCard({ dateLine, salutation, firstName, ready }: { dateLine: string; salutation: string; firstName?: string; ready: boolean }): React.JSX.Element {
  return <section className="briefing-card rise" aria-labelledby="today-greeting">
    <div className="relative flex items-center gap-4">
      <BriefingOrb />
      <div className="min-w-0 flex-1">
        <p className="briefing-eyebrow">{dateLine}</p>
        <h1 id="today-greeting" className="briefing-greeting">{salutation}{firstName ? <>, <strong>{firstName}</strong></> : null}</h1>
      </div>
    </div>
    {ready
      ? <Link href="/feed/all" className="button relative !min-h-12 self-start !px-6 !text-[15px]">View today&apos;s matches<Icon name="arrow" size={18} /></Link>
      : <div className="relative flex flex-col gap-3">
          <p className="text-sm text-navy">Add your education, field of study, skills and the opportunity types you want so we can find relevant matches.</p>
          <Link href="/profile" className="button !min-h-12 self-start !px-6 !text-[15px]">Complete your profile<Icon name="arrow" size={18} /></Link>
        </div>}
  </section>;
}

/** Saved opportunities closing soon, or, with nothing saved, the seeker's matches closing first (with a save button). */
export function ClosingSoon({ items, fromSaved }: { items: ClosingItem[]; fromSaved: boolean }): React.JSX.Element | null {
  if (!items.length) return null;
  return <section className="briefing-panel rise rise-2" aria-labelledby="closing-soon-title">
    <h2 id="closing-soon-title" className="section-label">{fromSaved ? "Closing soon" : "Closing soon in your matches"}</h2>
    <ul className="flex flex-col gap-3.5">
      {items.map((item) => <li key={item.opportunityId} className="relative flex items-center gap-3">
        <span className={`days-badge ${item.daysLeft <= 5 ? "days-badge-urgent" : ""}`}>
          <span className="text-lg font-extrabold leading-none">{item.daysLeft}</span>
          <span className="mt-0.5 text-[10px] font-bold">{item.daysLeft === 1 ? "day" : "days"}</span>
        </span>
        <span className="min-w-0 flex-1">
          <Link href={`/opportunity/${item.opportunityId}`} className="stretch clamp-1 block text-sm font-bold text-ink focus-visible:underline">{item.title}</Link>
          <span className="mt-0.5 block text-xs text-navy">{item.detail}</span>
        </span>
        {fromSaved ? <Icon name="chevron" size={16} className="shrink-0 text-navy" /> : <SaveButton opportunityId={item.opportunityId} savedId={item.savedId} />}
      </li>)}
    </ul>
  </section>;
}

/** One colour per position, so no two tiles look alike whatever their opportunity type. */
const TILE_TINTS = ["tint-job", "tint-scholarship", "tint-internship", "tint-fellowship", "tint-training"];

/** The opportunities matched to the most people across OppScout, the same for everyone. */
export function MostMatched({ rows }: { rows: MostMatchedRow[] }): React.JSX.Element | null {
  if (!rows.length) return null;
  return <section className="rise rise-3 flex flex-col gap-3.5" aria-labelledby="most-matched-title">
    <div className="flex items-start justify-between px-1">
      <h2 id="most-matched-title" className="section-label">Top Opportunities</h2>
      <Link href="/opportunities" className="shrink-0 whitespace-nowrap text-[13px] font-bold text-[#6B4E00] hover:text-ink">Browse all</Link>
    </div>
    <nav aria-label="Top opportunities" className="new-tiles">
      {rows.map((row, index) => <Link key={row.opportunityId} href={`/opportunity/${row.opportunityId}`} title={`${row.title} · ${row.organization}`} className={`tile tile-tinted ${TILE_TINTS[index % TILE_TINTS.length]} new-tile`}>
        <span className="org-mark" aria-hidden="true">{organizationInitials(row.organization)}</span>
        <span className="new-tile-type">{choiceLabel(row.category)}</span>
        <span className="clamp-3 text-[15px] font-extrabold leading-snug">{row.shortTitle}</span>
        <span className="clamp-1 text-xs font-semibold text-navy">{row.organization}</span>
        <span className="new-tile-closing"><Icon name="clock" size={14} />{row.closing}</span>
      </Link>)}
    </nav>
  </section>;
}

/** Shown only while the profile is incomplete, with the one field worth adding next. */
export function ProfileStrength({ nudge }: { nudge: ProfileNudge | null }): React.JSX.Element | null {
  if (!nudge) return null;
  return <section className="briefing-panel rise rise-4 !flex-row items-center !gap-3.5" aria-labelledby="profile-strength-title">
    <div className="profile-ring" style={{ "--progress": `${nudge.completeness}%` } as React.CSSProperties} role="img" aria-label={`Profile ${nudge.completeness}% complete`}>
      <span>{nudge.completeness}%</span>
    </div>
    <div className="min-w-0 flex-1">
      <h2 id="profile-strength-title" className="text-[15px] font-extrabold text-ink">Strengthen your profile</h2>
      <p className="mt-1 text-xs leading-5 text-navy">{nudge.tip}</p>
    </div>
    <Link href={nudge.href} className="icon-button shrink-0" aria-label={`Add ${nudge.field.toLowerCase()}`}><Icon name="chevron" size={16} /></Link>
  </section>;
}
