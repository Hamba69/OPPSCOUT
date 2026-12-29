import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { PhoneSignOut } from "@/components/phone-sign-out";

import { LEGAL } from "@/config/legal";
import { getPageUserEmail, requirePageAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

/** The publisher's account page. Switching to finding opportunities is here, not in the menu. */
export default async function PublisherProfilePage(): Promise<React.JSX.Element> {
  await requirePageAuth(["user", "organization", "admin"]);
  const email = await getPageUserEmail();
  return <main className="page-fill animate-in flex flex-col gap-6">
    <PageTitle title="Profile" backHref="/dashboard" backLabel="Back to postings" />
    <section className="surface flex flex-wrap items-center justify-between gap-4" aria-labelledby="publisher-account">
      <div className="min-w-0">
        <h2 id="publisher-account" className="surface-title">Account</h2>
        <p className="mt-2 break-words text-sm font-semibold text-ink">{email ?? "Your signed-in account"}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/reset-password?returnTo=%2Fdashboard%2Fprofile" className="button-secondary button-tone tone-teal">Change password</Link>
        <PhoneSignOut className="button-secondary" />
      </div>
    </section>
    <section className="surface" aria-labelledby="publisher-contact">
      <h2 id="publisher-contact" className="surface-title">Contact the reviewers</h2>
      <p className="mt-3 text-[13px] leading-6 text-navy">Questions about a posting in review, or a change you need to make?</p>
      <div className="mt-4 flex flex-wrap gap-3 sm:gap-4">
        <a href={`mailto:${LEGAL.privacyEmail}`} className="button-secondary button-tone tone-sky">Email: {LEGAL.privacyEmail}</a>
      </div>
    </section>
    <section className="surface" aria-labelledby="switch-mode">
      <h2 id="switch-mode" className="surface-title">Looking for opportunities yourself?</h2>
      <p className="mt-3 text-[13px] leading-6 text-navy">Use the same account to get matched to jobs, scholarships and more.</p>
      <Link href="/feed" className="button-secondary button-tone tone-violet mt-4">Switch to finding opportunities</Link>
    </section>
    <p className="text-xs text-navy">How we use your data: <Link className="underline" href="/privacy">Privacy Policy</Link> · <Link className="underline" href="/terms">Terms of Use</Link></p>
  </main>;
}
