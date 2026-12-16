import { notificationDailyCap, NOTIFICATION_RULES } from "@/config/notification-rules";
import { appUrl } from "@/config/app";
import type { Opportunity, PreferredChannel, UserProfile } from "@/core/entities/domain";
import type { NotificationChannel, NotificationPriority } from "@/core/interfaces/notification-channel";
import type { Repository, StoredMatchResult, StoredNotification } from "@/lib/repository/types";
import { buildRankedFeed } from "@/services/matching/feed";
import { isUserVisibleOpportunity } from "@/services/trust/user-publication-policy";

export interface ChannelRegistry {
  app: NotificationChannel;
  email: NotificationChannel;
  sms: NotificationChannel;
  ussd?: NotificationChannel;
}

export interface DeliveryAttempt {
  userId: string;
  opportunityId: string;
  triggerKey: string;
  channel?: "app" | "email" | "sms" | "ussd";
  status: "sent" | "delivered" | "failed" | "skipped";
  reason?: string;
}

function hoursUntil(date: Date, now: Date): number { return (date.getTime() - now.getTime()) / 3_600_000; }

function deadlineWindow(hours: number): number | null {
  return NOTIFICATION_RULES.deadlineWindowsHours.find((window, index, all) => {
    const next = all[index + 1] ?? 0;
    return hours <= window && hours > next;
  }) ?? null;
}

function selectedChannels(profile: UserProfile): Array<keyof ChannelRegistry> {
  const normalized = (channel: PreferredChannel): keyof ChannelRegistry => channel === "web" ? "app" : channel;
  return [...new Set([profile.preferredChannel, ...profile.secondaryChannels].map(normalized))];
}

/** Who a notification is for and what it is about. Summaries of several new listings have no single match. */
interface Target { userId: string; matchId: string | null; opportunityId: string }

function targetOf(match: StoredMatchResult): Target { return { userId: match.userId, matchId: match.id, opportunityId: match.opportunityId }; }

async function deliver(repository: Repository, channels: ChannelRegistry, target: Target, channel: keyof ChannelRegistry, triggerKey: string, priority: NotificationPriority, message: string, url?: string, title?: string): Promise<DeliveryAttempt> {
  const selected = channels[channel];
  if (!selected) return { userId: target.userId, opportunityId: target.opportunityId, triggerKey, channel, status: "failed", reason: `${channel}-channel-not-configured` };
  const notification = await repository.createNotification({ userId: target.userId, matchId: target.matchId, channel, status: "sent", triggerKey, message });
  try {
    const status = await selected.send({ userId: target.userId, matchId: target.matchId ?? undefined, message, priority, url, title });
    await repository.updateNotificationStatus(notification.id, status);
    return { userId: target.userId, opportunityId: target.opportunityId, triggerKey, channel, status };
  } catch (error) {
    await repository.updateNotificationStatus(notification.id, "failed");
    return { userId: target.userId, opportunityId: target.opportunityId, triggerKey, channel, status: "failed", reason: error instanceof Error ? error.message : "Unknown delivery failure" };
  }
}

function deliverToSelected(repository: Repository, channels: ChannelRegistry, profile: UserProfile, target: Target, triggerKey: string, priority: NotificationPriority, message: string, url?: string, title?: string): Promise<DeliveryAttempt[]> {
  return Promise.all(selectedChannels(profile).map((channel) => deliver(repository, channels, target, channel, triggerKey, priority, message, url, title)));
}

/** Listings seekers can see that were approved (published) after `since`, newest first. */
export async function recentlyPublishedOpportunities(repository: Repository, since: Date, now = new Date()): Promise<Opportunity[]> {
  const open = await repository.listOpportunities({ statuses: ["open", "closing_soon"] });
  return open
    .filter((opportunity) => opportunity.reviewedAt !== null && opportunity.reviewedAt > since && isUserVisibleOpportunity(opportunity, now))
    .sort((a, b) => b.reviewedAt!.getTime() - a.reviewedAt!.getTime());
}

export interface SchedulerContext {
  /** Listings published within the new-listing window. The worker loads them once for everyone; omitted, they are loaded here. */
  newListings?: Opportunity[];
}

const isSummaryKey = (key: string) => key.startsWith("digest:") || key.startsWith("new-listings:");

function plural(count: number, one: string, many: string): string { return `${count} ${count === 1 ? one : many}`; }

function digestDue(profile: UserProfile, recent: StoredNotification[], now: Date): boolean {
  const intervalDays = profile.notificationFrequency === "daily" ? 1 : 7;
  const since = new Date(now.getTime() - intervalDays * 86_400_000);
  return !recent.some((item) => item.sentAt >= since && item.status !== "failed" && (profile.notificationFrequency === "instant" || item.triggerKey.startsWith("digest:")));
}

export async function runNotificationScheduler(repository: Repository, channels: ChannelRegistry, userId: string, now = new Date(), context: SchedulerContext = {}): Promise<DeliveryAttempt[]> {
  const profile = await repository.getProfile(userId);
  if (!profile || !profile.notificationsEnabled) return [];
  const matches = await buildRankedFeed(repository, userId, now, undefined, {
    persist: false,
    telemetry: false,
    trigger: "notification_run",
  });
  const saved = await repository.listSaved(userId);
  const savedIds = new Set(saved.filter((item) => item.status === "saved").map((item) => item.opportunityId));
  const recentSince = new Date(now.getTime() - Math.max(NOTIFICATION_RULES.deduplicationWindowHours, 24 * 7) * 3_600_000);
  const recent = await repository.listRecentNotifications(userId, recentSince);
  const sentToday = recent.filter((item) => item.sentAt.toDateString() === now.toDateString() && item.status !== "failed" && !isSummaryKey(item.triggerKey)).length;
  let remaining = Math.max(notificationDailyCap() - sentToday, 0);
  const attempts: DeliveryAttempt[] = [];
  const publicUrl = appUrl();
  // "New" means approved since this person's last new-listings notice, and never older than the window.
  const windowStart = new Date(now.getTime() - NOTIFICATION_RULES.newListingWindowHours * 3_600_000);
  const lastSummary = recent.filter((item) => item.status !== "failed" && isSummaryKey(item.triggerKey)).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())[0];
  const newSince = lastSummary && lastSummary.sentAt > windowStart ? lastSummary.sentAt : windowStart;
  const newListings = (context.newListings ?? await recentlyPublishedOpportunities(repository, windowStart, now)).filter((item) => item.reviewedAt !== null && item.reviewedAt > newSince);
  const isNewListing = (opportunity: Opportunity) => opportunity.reviewedAt !== null && opportunity.reviewedAt > windowStart;

  for (const match of matches) {
    const opportunity = await repository.getOpportunity(match.opportunityId) ?? match.opportunity;
    if (!opportunity || !isUserVisibleOpportunity(opportunity, now)) continue;
    const majorChange = savedIds.has(opportunity.id) && opportunity.checkedAt.getTime() > match.createdAt.getTime();
    const changeKey = `${opportunity.id}:major-change:${opportunity.checkedAt.toISOString()}`;
    if (majorChange && !recent.some((item) => item.triggerKey === changeKey && item.status !== "failed")) {
      attempts.push(...await deliverToSelected(repository, channels, profile, targetOf(match), changeKey, "high", `${opportunity.title} changed after you saved it. Recheck the deadline and eligibility: ${publicUrl}/opportunity/${opportunity.id} · Preferences: ${publicUrl}/settings`, `${publicUrl}/opportunity/${opportunity.id}`, "A saved opportunity changed"));
      continue;
    }
    if (profile.notificationFrequency !== "instant") continue;
    const alreadySent = recent.some((item) => item.triggerKey.startsWith(`${opportunity.id}:`) && item.status !== "failed");
    if (alreadySent) { attempts.push({ userId, opportunityId: opportunity.id, triggerKey: `${opportunity.id}:deduplicated`, status: "skipped", reason: "48-hour-deduplication" }); continue; }
    const window = opportunity.deadline ? deadlineWindow(hoursUntil(opportunity.deadline, now)) : null;
    const deadlineEligible = window !== null && (savedIds.has(opportunity.id) || match.score >= NOTIFICATION_RULES.reminderFitScore);
    const optedIntoCategory = profile.opportunityCategories.length === 0 || profile.opportunityCategories.includes(opportunity.category);
    const highFitEligible = match.score >= NOTIFICATION_RULES.highFitScore && optedIntoCategory;
    const newMatchEligible = isNewListing(opportunity) && match.score >= NOTIFICATION_RULES.newMatchScore && optedIntoCategory;
    if (!deadlineEligible && !highFitEligible && !newMatchEligible) continue;
    const channelCount = selectedChannels(profile).length;
    if (remaining < channelCount) { attempts.push({ userId, opportunityId: opportunity.id, triggerKey: `${opportunity.id}:daily-cap`, status: "skipped", reason: "daily-cap" }); continue; }
    const link = `${publicUrl}/opportunity/${opportunity.id}`;
    const kind = deadlineEligible ? "deadline" : isNewListing(opportunity) ? "new-match" : "high-fit";
    const triggerKey = kind === "deadline" ? `${opportunity.id}:deadline:${window}` : `${opportunity.id}:${kind}`;
    const message = kind === "deadline"
      ? `${opportunity.title} closes in about ${window} hours. Review it now: ${link} · Preferences: ${publicUrl}/settings`
      : kind === "new-match"
        ? `New on OppScout: ${opportunity.title} is a ${match.score}% match for you. See why: ${link} · Preferences: ${publicUrl}/settings`
        : `${opportunity.title} is a ${match.score}% match for you. See why: ${link} · Preferences: ${publicUrl}/settings`;
    const title = kind === "deadline" ? "Deadline coming up" : kind === "new-match" ? "New match for you" : "A strong match for you";
    attempts.push(...await deliverToSelected(repository, channels, profile, targetOf(match), triggerKey, highFitEligible || kind === "new-match" ? "high" : "normal", message, link, title));
    remaining -= channelCount;
  }

  const newMatchIds = new Set(matches.filter((match) => newListings.some((item) => item.id === match.opportunityId)).map((match) => match.opportunityId));
  const newCountLine = newListings.length
    ? `${plural(newListings.length, "new opportunity was", "new opportunities were")} added${newMatchIds.size ? `, ${plural(newMatchIds.size, "matches", "match")} your profile` : ""}.`
    : "";

  // Instant: one short notice whenever new listings have been published since the last one.
  if (profile.notificationFrequency === "instant" && newListings.length > 0) {
    const highlights = [...newListings].sort((a, b) => Number(newMatchIds.has(b.id)) - Number(newMatchIds.has(a.id))).slice(0, 3).map((item) => item.title);
    const message = `${newCountLine} ${highlights.join("; ")}. Browse them: ${publicUrl}/feed · Preferences: ${publicUrl}/settings`;
    const key = `new-listings:${now.toISOString()}`;
    attempts.push(...await deliverToSelected(repository, channels, profile, { userId, matchId: null, opportunityId: newListings[0]!.id }, key, "normal", message, `${publicUrl}/feed`, "New opportunities on OppScout"));
    return attempts;
  }

  if (!attempts.some((item) => item.status === "sent" || item.status === "delivered") && (matches.length > 0 || newListings.length > 0) && digestDue(profile, recent, now)) {
    const top = matches.slice(0, 3);
    const titles = top.length ? top.map((item) => item.opportunity?.title ?? "Opportunity") : newListings.slice(0, 3).map((item) => item.title);
    const message = `Your OppScout digest: ${newCountLine ? `${newCountLine} ` : ""}${top.length ? "Your top matches" : "Newest"}: ${titles.join("; ")}. Open your ranked feed: ${publicUrl}/feed · Preferences: ${publicUrl}/settings`;
    const digestKey = `digest:${profile.notificationFrequency}:${now.toISOString().slice(0, 10)}`;
    const target: Target = top[0] ? targetOf(top[0]) : { userId, matchId: null, opportunityId: newListings[0]!.id };
    attempts.push(...await deliverToSelected(repository, channels, profile, target, digestKey, "digest", message, `${publicUrl}/feed`, "Your OppScout digest"));
  }
  return attempts;
}
