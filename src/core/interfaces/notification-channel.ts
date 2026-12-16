export type NotificationPriority = "high" | "normal" | "digest";

export interface NotificationPayload {
  userId: string;
  matchId?: string;
  message: string;
  priority: NotificationPriority;
  /** The page the notification is about, opened when someone taps a push notification. */
  url?: string;
  /** Short heading for push notifications and email subjects, e.g. "New match for you". */
  title?: string;
}

export type DeliveryStatus = "sent" | "delivered" | "failed";

export interface NotificationChannel {
  send(payload: NotificationPayload): Promise<DeliveryStatus>;
}
