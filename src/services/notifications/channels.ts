import "server-only";

import { appUrl } from "@/config/app";
import type { Repository } from "@/lib/repository/types";
import { ResendEmailChannel } from "@/services/notifications/email/resend-email-channel";
import type { ChannelRegistry } from "@/services/notifications/scheduler";
import { AfricasTalkingSmsChannel } from "@/services/notifications/sms/africas-talking-sms-channel";
import { RedisUssdInbox, UssdNotificationChannel } from "@/services/notifications/ussd/ussd-notification-channel";
import { WebPushChannel } from "@/services/notifications/web-push-channel";

/** Which ways of reaching people are set up. Settings offers only these. */
export function configuredChannels(): Array<"web" | "email" | "sms"> {
  const sender = process.env.OPPSCOUT_EMAIL_FROM ?? "";
  return [
    // The sample sender in .env.example cannot send anything.
    ...(process.env.RESEND_API_KEY && sender && !/@example\.(com|org)/i.test(sender) ? ["email" as const] : []),
    ...(process.env.AFRICASTALKING_API_KEY && process.env.AFRICASTALKING_USERNAME ? ["sms" as const] : []),
    "web" as const,
  ];
}

export function notificationChannels(repository: Repository): ChannelRegistry {
  const ready = configuredChannels();
  return {
    app: new WebPushChannel(repository, undefined, undefined, appUrl()),
    ...(ready.includes("email") ? { email: new ResendEmailChannel(async (userId) => (await repository.getProfile(userId))?.email ?? null) } : {}),
    ...(ready.includes("sms") ? { sms: new AfricasTalkingSmsChannel(async (userId) => (await repository.getProfile(userId))?.phone ?? null) } : {}),
    ...(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? { ussd: new UssdNotificationChannel(new RedisUssdInbox()) } : {}),
  };
}
