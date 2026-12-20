import type { PushSubscriptionJson, RequestOptions } from "web-push";

import { vapidDetails, type VapidDetails } from "@/config/push";
import type { DeliveryStatus, NotificationChannel, NotificationPayload, NotificationPriority } from "@/core/interfaces/notification-channel";
import type { Repository } from "@/lib/repository/types";
import { isPushEndpoint } from "@/lib/push-endpoint";
import { sendPushNotification } from "@/services/notifications/push-transport";

export type PushSender = (subscription: PushSubscriptionJson, payload: string, options: RequestOptions) => Promise<{ statusCode: number }>;

/** What the service worker (public/sw.js) receives and shows. */
export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

const URGENCY: Record<NotificationPriority, RequestOptions["urgency"]> = { high: "high", normal: "normal", digest: "low" };
// Alerts are about deadlines, so a push that cannot be delivered within three days is no longer worth showing.
const TTL_SECONDS = 3 * 24 * 60 * 60;

/** Notification text is written for email and SMS, with links inline. A push shows the words and opens the link on tap. */
export function pushMessage(payload: NotificationPayload, appUrl?: string): PushMessage {
  const firstLink = payload.message.match(/https?:\/\/\S+/)?.[0];
  const body = payload.message
    .replace(/\s*·\s*Preferences:\s*\S+\s*$/u, "")
    .replace(/:?\s*https?:\/\/\S+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const target = payload.url ?? firstLink ?? "/feed";
  let url = target;
  try {
    const parsed = new URL(target, appUrl ?? "https://oppscout.invalid");
    url = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    url = "/feed";
  }
  const title = payload.title ?? (payload.priority === "digest" ? "Your OppScout digest" : payload.priority === "high" ? "OppScout: a strong match" : "OppScout reminder");
  return { title, body: body || "You have a new update on OppScout.", url, tag: payload.matchId };
}

function statusCodeOf(error: unknown): number | undefined {
  return typeof error === "object" && error !== null && "statusCode" in error && typeof error.statusCode === "number" ? error.statusCode : undefined;
}

/**
 * The "app" channel: the notification row the scheduler stores already shows in the app, and this also pushes it
 * to every phone or computer where the person turned notifications on. With no devices, the in-app notice alone
 * counts as delivered. Devices the push service reports as gone (404/410) are removed.
 */
export class WebPushChannel implements NotificationChannel {
  public constructor(
    private readonly repository: Pick<Repository, "listPushSubscriptions" | "deletePushSubscription" | "markPushSubscriptionUsed">,
    private readonly vapid: VapidDetails | null = vapidDetails(),
    private readonly sender: PushSender = sendPushNotification,
    private readonly appUrl?: string,
  ) {}

  public async send(payload: NotificationPayload): Promise<DeliveryStatus> {
    if (!this.vapid) return "delivered";
    const devices = await this.repository.listPushSubscriptions(payload.userId);
    if (!devices.length) return "delivered";
    const body = JSON.stringify(pushMessage(payload, this.appUrl));
    const options: RequestOptions = { vapidDetails: this.vapid, TTL: TTL_SECONDS, urgency: URGENCY[payload.priority], timeout: 10_000 };
    const results = await Promise.all(devices.map(async (device) => {
      try {
        if (!isPushEndpoint(device.endpoint)) throw new Error("Invalid push endpoint.");
        await this.sender({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, body, options);
        await this.repository.markPushSubscriptionUsed(device.id).catch(() => undefined);
        return "sent" as const;
      } catch (error) {
        const status = statusCodeOf(error);
        if (status === 404 || status === 410) {
          await this.repository.deletePushSubscription(device.endpoint).catch(() => undefined);
          return "gone" as const;
        }
        return "failed" as const;
      }
    }));
    if (results.includes("sent")) return "sent";
    // Every device has been uninstalled or unsubscribed: the notice is still in the app.
    if (results.every((result) => result === "gone")) return "delivered";
    throw new Error("Push delivery failed on every device.");
  }
}
