import Link from "next/link";

import { SaveButton } from "@/components/save-button";
import { formatDate } from "@/lib/dates";
import { NO_DEADLINE_LABEL } from "@/lib/deadline-label";
import { listTitle } from "@/lib/opportunity-title";

/** Listings published within this many days carry a "New" mark. */
export const NEW_FOR_DAYS = 7;

export function isNewListing(publicationDate: Date | string | null | undefined, now: Date): boolean {
  if (!publicationDate) return false;
  const age = now.getTime() - new Date(publicationDate).getTime();
  return age >= 0 && age <= NEW_FOR_DAYS * 86_400_000;
}

export type ScoreTier = "strong" | "good" | "fair";
export function scoreTier(score: number): ScoreTier {
  return score >= 85 ? "strong" : score >= 70 ? "good" : "fair";
}

export interface ScoreFirstCardProps {
  opportunityId: string;
  href: string;
  linkLabel: string;
  title: string;
  organization: string;
  location: string;
  workMode: string;
  category: string;
  categoryLabel: string;
  isNew: boolean;
  /** Null on the Opportunities page for listings that are not one of the person's matches. */
  score: number | null;
  deadline: Date | string | null;
  daysLeft: number | null;
  /** The person's existing save of this listing, if any. */
  savedId?: string | null;
}

/** Up to two initials for the organisation mark ("Makerere University" -> "MU"). */
export function organizationInitials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((word) => word && !/^(of|the|and|for|de|la)$/i.test(word));
  const initials = words.slice(0, 2).map((word) => word[0]!.toUpperCase()).join("");
  return initials || "OS";
}

/**
 * Card shared by matches and the Opportunities page: the organisation's mark on the left, the details in the
 * middle and the match as a yellow ring on the right. A listing with no score has no ring.
 */
export function ScoreFirstCard(props: ScoreFirstCardProps): React.JSX.Element {
  const { score, daysLeft } = props;
  const urgent = daysLeft !== null && daysLeft > 0 && daysLeft <= 3;
  const workMode = props.workMode && props.workMode !== "unknown" && props.workMode.toLowerCase() !== props.location.toLowerCase() ? props.workMode : null;
  const deadline = urgent
    ? `Closes in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`
    : props.deadline ? `Closes ${formatDate(props.deadline, { day: "numeric", month: "short" })}` : NO_DEADLINE_LABEL;

  return (
    <article className="opp-card score-card">
      <span className="org-mark" aria-hidden="true">{organizationInitials(props.organization)}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 text-[11px] font-extrabold uppercase tracking-[.06em] text-[#5B6576]">{props.categoryLabel}{props.isNew ? <> · <span className="text-[#2F5A0A]">New</span></> : null}</span>
          <SaveButton opportunityId={props.opportunityId} savedId={props.savedId} />
        </div>
        <h2 className="clamp-2 -mt-1 text-base font-bold leading-snug text-ink">
          <Link className="stretch focus-visible:underline" href={props.href} aria-label={props.linkLabel}>{listTitle(props.title, props.organization)}</Link>
        </h2>
        <p className="clamp-1 text-xs text-navy">{props.organization} · {props.location}{workMode ? <> · <span className="capitalize">{workMode}</span></> : null}</p>
        <span className={urgent ? "deadline-urgent" : "deadline-calm"}>{deadline}</span>
      </div>
      {score !== null && <div className={`score-block score-ring score-${scoreTier(score)}`} style={{ "--score": `${score}%` } as React.CSSProperties}><span className="score-value">{score}%</span><span className="sr-only">match</span></div>}
    </article>
  );
}
