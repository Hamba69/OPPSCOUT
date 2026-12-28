import "server-only";

import { appUrl } from "@/config/app";
import type { Repository } from "@/lib/repository/types";
import type { ChannelRegistry } from "@/services/notifications/scheduler";
import { RedisUssdInbox, UssdNotificationChannel } from "@/services/notifications/ussd/ussd-notification-channel";
import { WebPushChannel } from "@/services/notifications/web-push-channel";

/**
 * Alerts are phone notifications, switched on or off in Settings. Email and SMS are left out on purpose: there is no
 * longer a way to turn them off, so people who chose them before get phone notifications instead. USSD has its own menu.
 */
export function notificationChannels(repository: Repository): ChannelRegistry {
  return {
    app: new WebPushChannel(repository, undefined, undefined, appUrl()),
    ...(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? { ussd: new UssdNotificationChannel(new RedisUssdInbox()) } : {}),
  };
}
