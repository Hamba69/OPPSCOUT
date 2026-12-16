import type { Repository } from "@/lib/repository/types";
import type { ChannelRegistry, DeliveryAttempt } from "@/services/notifications/scheduler";
import { NOTIFICATION_RULES } from "@/config/notification-rules";
import { recentlyPublishedOpportunities, runNotificationScheduler } from "@/services/notifications/scheduler";

export async function runNotificationWorker(repository: Repository, channels: ChannelRegistry, now = new Date()): Promise<DeliveryAttempt[]> {
  const profiles = await repository.listProfiles();
  // Load newly published listings once for everyone instead of once per person.
  const newListings = await recentlyPublishedOpportunities(repository, new Date(now.getTime() - NOTIFICATION_RULES.newListingWindowHours * 3_600_000), now);
  const batches = await Promise.all(
    profiles.filter((profile) => profile.notificationsEnabled).map((profile) => runNotificationScheduler(repository, channels, profile.id, now, { newListings })),
  );
  return batches.flat();
}
