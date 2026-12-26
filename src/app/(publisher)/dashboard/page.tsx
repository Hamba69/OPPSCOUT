import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/page-title";

import { EmptyState } from "@/components/empty-state";
import { PublisherOpportunityTable } from "@/components/publisher-opportunity-table";
import { ReviewJourney } from "@/components/review-journey";
import { requirePageAuth } from "@/lib/auth";
import { getRepository } from "@/lib/repository";
import { listOwnListings } from "@/services/ingestion/member-submission";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Postings" };

export default async function MyPostingsPage({ searchParams }: { searchParams: Promise<{ posted?: string; updated?: string }> }): Promise<React.JSX.Element> {
  const auth = await requirePageAuth(["user", "organization", "admin"]);
  const [{ posted, updated }, listings] = await Promise.all([searchParams, listOwnListings(await getRepository(), auth)]);
  return <main className="animate-in flex flex-col gap-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <PageTitle title="Postings" showBack={false} />
      {listings.length > 0 && <Link href="/dashboard/new" className="button">Post an opportunity</Link>}
    </div>
    {(posted || updated) && <ReviewJourney edited={!posted} />}
    {listings.length ? <>
      <PublisherOpportunityTable opportunities={listings} title="Your listings" filterable />
      <section className="surface text-sm text-navy" aria-label="What the statuses mean">
        <p><strong className="text-ink">In review:</strong> waiting for our team. <strong className="text-ink">Published:</strong> live for people it suits. <strong className="text-ink">Changes requested:</strong> edit it and save to send it back for review. <strong className="text-ink">Closed:</strong> past its closing date or taken down.</p>
      </section>
    </> : <div className="frame-centre"><EmptyState title="Share your first opportunity" description="Post a job, internship, scholarship, fellowship or grant. Our team reviews every post before it goes live." href="/dashboard/new" action="Post an opportunity" background="white" /></div>}
  </main>;
}
