import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/page-title";

import { SavedList, type SavedListItem } from "@/components/saved-list";
import { choiceLabel } from "@/services/profile/choices";

import { requirePageAuth } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { NO_DEADLINE_LABEL } from "@/lib/deadline-label";
import { getRepository } from "@/lib/repository";
import { listTitle } from "@/lib/opportunity-title";
import { isUserVisibleOpportunity } from "@/services/trust/user-publication-policy";

export const metadata: Metadata = { title: "Saved" };

export const dynamic = "force-dynamic";

export default async function SavedPage(): Promise<React.JSX.Element> {
  const [repository, auth] = await Promise.all([getRepository(), requirePageAuth(["user"])]);
  const { userId } = auth;
  const saved = await repository.listSaved(userId);
  const opportunities = new Map((await repository.listOpportunities({ opportunityIds: saved.map((item) => item.opportunityId) })).map((opportunity) => [opportunity.id, opportunity]));
  const now = new Date().getTime();
  const daysUntil = (deadline: Date | null | undefined): number | null => deadline ? Math.ceil((deadline.getTime() - now) / 86_400_000) : null;

  // Soonest deadline first; closed ones and those with no deadline go last.
  const rank = (days: number | null): number => days === null ? Number.MAX_SAFE_INTEGER - 1 : days <= 0 ? Number.MAX_SAFE_INTEGER : days;
  const items: SavedListItem[] = saved.flatMap((item) => {
    const opportunity = opportunities.get(item.opportunityId);
    if (!opportunity || !isUserVisibleOpportunity(opportunity)) return [];
    const organization = opportunity.organization?.name ?? opportunity.organizationName ?? "Source organization";
    const days = daysUntil(opportunity.deadline);
    const deadlineLabel = days === null ? NO_DEADLINE_LABEL
      : days <= 0 ? "Closed"
      : days <= 7 ? `${days} ${days === 1 ? "day" : "days"} left`
      : `Closes ${formatDate(opportunity.deadline!, { day: "numeric", month: "short" })}`;
    return [{ days, entry: {
      id: item.id, opportunityId: opportunity.id, status: item.status, category: choiceLabel(opportunity.category),
      organization, title: listTitle(opportunity.title, organization), deadlineLabel, urgent: days !== null && days > 0 && days <= 3,
    } }];
  }).sort((a, b) => rank(a.days) - rank(b.days)).map(({ entry }) => entry);

  return (
    <main className="animate-in flex flex-col gap-6">
      <PageTitle title="Saved" backLabel="Back to matches" />
      {items.length ? <SavedList items={items} /> : (
        <section className="surface frame-centre py-10 text-center">
          <div className="flex justify-center"><span className="orb block size-14" aria-hidden="true" /></div>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Your shortlist is empty</h2>
          <p className="mt-2 text-navy">Found something promising? Save a match to keep its deadline and next steps together here.</p>
          <Link href="/feed" className="button mt-5">Browse matches</Link>
        </section>
      )}
    </main>
  );
}
