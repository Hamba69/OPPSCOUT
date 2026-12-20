// web-push 4 is plain ESM without bundled types; this covers the parts OppScout uses.
declare module "web-push" {
  export interface PushSubscriptionJson {
    endpoint: string;
    keys: { p256dh: string; auth: string };
  }

  export interface SendResult {
    statusCode: number;
    body: string;
    headers: Record<string, string>;
  }

  export interface RequestOptions {
    vapidDetails?: { subject: string; publicKey: string; privateKey: string };
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    topic?: string;
    timeout?: number;
  }

  export class WebPushError extends Error {
    statusCode: number;
    body: string;
    endpoint: string;
  }

  export function sendNotification(subscription: PushSubscriptionJson, payload?: string | Buffer, options?: RequestOptions): Promise<SendResult>;
  export function generateRequestDetails(subscription: PushSubscriptionJson, payload: string | Buffer, options?: RequestOptions): { endpoint: string; method: string; headers: Record<string, string | number>; body: Buffer | null };
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
}
