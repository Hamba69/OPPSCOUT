import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { ClosingSoon, MostMatched, ProfileStrength, TodayCard } from "@/components/home-briefing";
import { requirePageAuth } from "@/lib/auth";
import { APP_TIME_ZONE } from "@/lib/dates";
import { loadFeedItems } from "@/lib/feed-items";
import { loadMostMatched, loadSavedClosing, matchClosing, type ClosingItem } from "@/lib/home-briefing";
import { getUserProfile } from "@/lib/profile-store";
import { isProfileCompleteForMatching } from "@/services/profile/completeness";
import { profileNudge } from "@/services/profile/nudge";

export const metadata: Metadata = { title: "Home" };

export const dynamic = "force-dynamic";

/** With nothing saved closing soon, falls back to the seeker's matches. Streams in, because it runs matching. */
async function MatchClosing({ matches }: { matches: Promise<ClosingItem[]> }): Promise<React.JSX.Element | null> {
  return <ClosingSoon items={await matches} fromSaved={false} />;
}

/** The same list for everyone, cached for a few hours, without anything "Closing soon" already shows just above. */
async function MostMatchedSection({ now, closing }: { now: Date; closing: Promise<ClosingItem[]> }): Promise<React.JSX.Element | null> {
  const [rows, shown] = await Promise.all([loadMostMatched(now).catch(() => []), closing.catch(() => [])]);
  const above = new Set(shown.map((item) => item.opportunityId));
  return <MostMatched rows={rows.filter((row) => !above.has(row.opportunityId))} />;
}

/**
 * Matches home: a daily briefing. The first card carries the date, the greeting and "View today's matches",
 * which opens /feed/all. The sections below each appear only when they have something to show.
 */
export default async function FeedPage({ searchParams }: { searchParams: Promise<{ type?: string }> }): Promise<React.JSX.Element> {
  const auth = await requirePageAuth(["user", "organization", "admin"]);
  if (auth.role === "admin") redirect("/admin/kpis");
  // Category views live on their own page now; keep old /feed?type= links working.
  const { type = "" } = await searchParams;
  if (type.trim()) redirect(`/feed/${encodeURIComponent(type.trim().toLowerCase())}`);
  const { userId } = auth;
  const profile = await getUserProfile(userId);
  // No redirect to /profile: home always opens. Without a saved profile it shows "Complete your profile".

  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: APP_TIME_ZONE }).format(now));
  const salutation = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateLine = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE }).format(now);
  const firstName = profile?.name?.trim().split(/\s+/)[0] || undefined;
  const ready = profile ? isProfileCompleteForMatching(profile) : false;

  const savedClosing = await loadSavedClosing(userId, now);
  const closing: Promise<ClosingItem[]> = !savedClosing.length && ready && profile
    ? loadFeedItems(userId, profile, now).then(matchClosing)
    : Promise.resolve(savedClosing);

  return (
    <main className="page-fill animate-in flex flex-col gap-7">
      <TodayCard dateLine={dateLine} salutation={salutation} firstName={firstName} ready={ready} />
      {savedClosing.length > 0 && <ClosingSoon items={savedClosing} fromSaved />}
      {!savedClosing.length && ready && <Suspense fallback={null}><MatchClosing matches={closing} /></Suspense>}
      <Suspense fallback={null}><MostMatchedSection now={now} closing={closing} /></Suspense>
      {/* Until matching can run, the first card already asks for the profile. */}
      {ready && profile && <ProfileStrength nudge={profileNudge(profile)} />}
    </main>
  );
}
