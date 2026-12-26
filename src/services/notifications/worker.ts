import type { Repository } from "@/lib/repository/types";
import type { ChannelRegistry, DeliveryAttempt } from "@/services/notifications/scheduler";
import { NOTIFICATION_RULES } from "@/config/notification-rules";
import { recentlyPublishedOpportunities, runNotificationScheduler } from "@/services/notifications/scheduler";

export interface NotificationRun {
  attempts: DeliveryAttempt[];
  people: number;
  /** People whose run failed. One person's problem never stops the rest. */
  errors: number;
  /** People not reached before time ran out. */
  notReached: number;
}

/** People handled at the same time. Keeps the database and email provider from being flooded. */
const BATCH = 5;

/** Alerts and reminders for everyone who has them on. Stops starting new people once `budgetMs` has passed. */
export async function runNotifications(repository: Repository, channels: ChannelRegistry, now = new Date(), budgetMs = Number.POSITIVE_INFINITY): Promise<NotificationRun> {
  const startedAt = Date.now();
  // Load newly published listings once for everyone instead of once per person.
  const [profiles, newListings] = await Promise.all([
    repository.listProfiles(),
    recentlyPublishedOpportunities(repository, new Date(now.getTime() - NOTIFICATION_RULES.newListingWindowHours * 3_600_000), now),
  ]);
  const wanted = profiles.filter((profile) => profile.notificationsEnabled);
  // Start at a different person each day, so nobody is always last if time runs out.
  const offset = wanted.length ? (Math.floor(now.getTime() / 86_400_000) * 97) % wanted.length : 0;
  const queue = [...wanted.slice(offset), ...wanted.slice(0, offset)];
  const run: NotificationRun = { attempts: [], people: 0, errors: 0, notReached: 0 };
  for (let index = 0; index < queue.length; index += BATCH) {
    if (Date.now() - startedAt >= budgetMs) { run.notReached = queue.length - index; break; }
    const results = await Promise.allSettled(queue.slice(index, index + BATCH).map((profile) => runNotificationScheduler(repository, channels, profile.id, now, { newListings })));
    for (const result of results) {
      run.people += 1;
      if (result.status === "fulfilled") run.attempts.push(...result.value); else run.errors += 1;
    }
  }
  return run;
}
