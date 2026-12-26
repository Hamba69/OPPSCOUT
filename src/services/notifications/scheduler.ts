import { notificationDailyCap, NOTIFICATION_RULES } from "@/config/notification-rules";
import { appUrl } from "@/config/app";
import { formatDate } from "@/lib/dates";
import type { Opportunity, PreferredChannel, UserProfile } from "@/core/entities/domain";
import type { NotificationChannel, NotificationPriority } from "@/core/interfaces/notification-channel";
import type { Repository, StoredMatchResult, StoredNotification } from "@/lib/repository/types";
import { buildRankedFeed } from "@/services/matching/feed";
import { isUserVisibleOpportunity } from "@/services/trust/user-publication-policy";

export interface ChannelRegistry {
  app: NotificationChannel;
  /** Left out when the provider is not set up. */
  email?: NotificationChannel;
  sms?: NotificationChannel;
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

/** "closes in 3 days", worked out from the real closing time in Uganda. */
function closingPhrase(deadline: Date, now: Date): string {
  const today = formatDate(now);
  if (formatDate(deadline) === today) return "closes today";
  if (formatDate(deadline) === formatDate(now.getTime() + 86_400_000)) return "closes tomorrow";
  return `closes in ${Math.ceil(hoursUntil(deadline, now) / 24)} days`;
}

/** The channels this person chose that are set up. With none of them available, the app channel is used. */
function selectedChannels(profile: UserProfile, channels: ChannelRegistry): Array<keyof ChannelRegistry> {
  const normalized = (channel: PreferredChannel): keyof ChannelRegistry => channel === "web" ? "app" : channel;
  const chosen = [...new Set([profile.preferredChannel, ...profile.secondaryChannels].map(normalized))].filter((channel) => channels[channel]);
  return chosen.length ? chosen : ["app"];
}

/** Who a notification is for and what it is about. Summaries of several new listings have no single match. */
interface Target { userId: string; matchId: string | null; opportunityId: string }

/** Matches are usually worked out on the spot and not stored; the database only accepts a link to a stored one. */
function targetOf(match: StoredMatchResult, storedMatchIds: ReadonlySet<string>): Target { return { userId: match.userId, matchId: storedMatchIds.has(match.id) ? match.id : null, opportunityId: match.opportunityId }; }

async function deliver(repository: Repository, channels: ChannelRegistry, target: Target, channel: keyof ChannelRegistry, triggerKey: string, priority: NotificationPriority, message: string, url?: string, title?: string): Promise<DeliveryAttempt> {
  const selected = channels[channel];
  if (!selected) return { userId: target.userId, opportunityId: target.opportunityId, triggerKey, channel, status: "failed", reason: `${channel}-channel-not-configured` };
  let notification: StoredNotification;
  // Without this record the same alert would be sent again next time, so nothing is sent if it cannot be written.
  try { notification = await repository.createNotification({ userId: target.userId, matchId: target.matchId, channel, status: "sent", triggerKey, message }); }
  catch { return { userId: target.userId, opportunityId: target.opportunityId, triggerKey, channel, status: "failed", reason: "could-not-record" }; }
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
  return Promise.all(selectedChannels(profile, channels).map((channel) => deliver(repository, channels, target, channel, triggerKey, priority, message, url, title)));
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
  const [saved, storedMatches] = await Promise.all([repository.listSaved(userId), repository.listMatches(userId)]);
  const storedMatchIds = new Set(storedMatches.map((match) => match.id));
  const appliedIds = new Set(saved.filter((item) => item.status === "applied").map((item) => item.opportunityId));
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

  // Saved listings still get closing-date reminders when they are not among the person's matches.
  const matchedIds = new Set(matches.map((match) => match.opportunityId));
  const unmatchedSaved = [...savedIds].filter((id) => !matchedIds.has(id));
  const savedListings = unmatchedSaved.length ? await repository.listOpportunities({ opportunityIds: unmatchedSaved }) : [];
  const dueWindow = (opportunity: Opportunity) => opportunity.deadline ? deadlineWindow(hoursUntil(opportunity.deadline, now)) : null;
  const candidates = [
    ...matches.flatMap((match) => match.opportunity ? [{ opportunity: match.opportunity, score: match.score, createdAt: match.createdAt, target: targetOf(match, storedMatchIds) }] : []),
    ...savedListings.map((opportunity) => ({ opportunity, score: 0, createdAt: now, target: { userId, matchId: null, opportunityId: opportunity.id } satisfies Target })),
  ].filter(({ opportunity }) => isUserVisibleOpportunity(opportunity, now) && !appliedIds.has(opportunity.id));
  // Reminders for saved listings come first, so the daily cap never drops them in favour of suggestions.
  const first = ({ opportunity }: { opportunity: Opportunity }) => Number(savedIds.has(opportunity.id) && dueWindow(opportunity) !== null);
  candidates.sort((left, right) => first(right) - first(left));

  for (const { opportunity, score, createdAt, target } of candidates) {
    const isSaved = savedIds.has(opportunity.id);
    const majorChange = isSaved && opportunity.checkedAt.getTime() > createdAt.getTime();
    const changeKey = `${opportunity.id}:major-change:${opportunity.checkedAt.toISOString()}`;
    if (majorChange && !recent.some((item) => item.triggerKey === changeKey && item.status !== "failed")) {
      attempts.push(...await deliverToSelected(repository, channels, profile, target, changeKey, "high", `${opportunity.title} changed after you saved it. Recheck the deadline and eligibility: ${publicUrl}/opportunity/${opportunity.id} · Preferences: ${publicUrl}/settings`, `${publicUrl}/opportunity/${opportunity.id}`, "A saved opportunity changed"));
      continue;
    }
    const window = dueWindow(opportunity);
    const deadlineKey = `${opportunity.id}:deadline:${window}`;
    const earlier = recent.filter((item) => item.triggerKey.startsWith(`${opportunity.id}:`) && item.status !== "failed");
    // Each closing-date reminder (7 days, 3 days, 24 hours) goes out once; an earlier one must not block the next.
    const deadlineEligible = window !== null && (isSaved || score >= NOTIFICATION_RULES.reminderFitScore) && !earlier.some((item) => item.triggerKey === deadlineKey);
    // People on a daily or weekly digest still hear about closing dates for listings they saved.
    if (profile.notificationFrequency !== "instant" && !(deadlineEligible && isSaved)) continue;
    if (!deadlineEligible && earlier.length) { attempts.push({ userId, opportunityId: opportunity.id, triggerKey: `${opportunity.id}:deduplicated`, status: "skipped", reason: "48-hour-deduplication" }); continue; }
    const optedIntoCategory = profile.opportunityCategories.length === 0 || profile.opportunityCategories.includes(opportunity.category);
    const highFitEligible = score >= NOTIFICATION_RULES.highFitScore && optedIntoCategory;
    const newMatchEligible = isNewListing(opportunity) && score >= NOTIFICATION_RULES.newMatchScore && optedIntoCategory;
    if (!deadlineEligible && !highFitEligible && !newMatchEligible) continue;
    const channelCount = selectedChannels(profile, channels).length;
    if (remaining < channelCount) { attempts.push({ userId, opportunityId: opportunity.id, triggerKey: `${opportunity.id}:daily-cap`, status: "skipped", reason: "daily-cap" }); continue; }
    const link = `${publicUrl}/opportunity/${opportunity.id}`;
    const kind = deadlineEligible ? "deadline" : isNewListing(opportunity) ? "new-match" : "high-fit";
    const triggerKey = kind === "deadline" ? deadlineKey : `${opportunity.id}:${kind}`;
    const message = kind === "deadline"
      ? `${opportunity.title} ${closingPhrase(opportunity.deadline!, now)}. Review it now: ${link} · Preferences: ${publicUrl}/settings`
      : kind === "new-match"
        ? `New on OppScout: ${opportunity.title} is a ${score}% match for you. See why: ${link} · Preferences: ${publicUrl}/settings`
        : `${opportunity.title} is a ${score}% match for you. See why: ${link} · Preferences: ${publicUrl}/settings`;
    const title = kind === "deadline" ? "Deadline coming up" : kind === "new-match" ? "New match for you" : "A strong match for you";
    attempts.push(...await deliverToSelected(repository, channels, profile, target, triggerKey, highFitEligible || kind === "new-match" ? "high" : "normal", message, link, title));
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
    const target: Target = top[0] ? targetOf(top[0], storedMatchIds) : { userId, matchId: null, opportunityId: newListings[0]!.id };
    attempts.push(...await deliverToSelected(repository, channels, profile, target, digestKey, "digest", message, `${publicUrl}/feed`, "Your OppScout digest"));
  }
  return attempts;
}
