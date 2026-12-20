import "server-only";

import { request } from "node:https";
import { generateRequestDetails, type PushSubscriptionJson, type RequestOptions } from "web-push";
import { isPushEndpoint, pushAgent } from "@/lib/push-endpoint";

/** Keep web-push encryption/VAPID; bound the destination, response and total delivery time. */
export async function sendPushNotification(subscription: PushSubscriptionJson, payload: string, options: RequestOptions): Promise<{ statusCode: number }> {
  if (!isPushEndpoint(subscription.endpoint)) throw new Error("Invalid push endpoint.");
  const details = generateRequestDetails(subscription, payload, options);
  return new Promise((resolve, reject) => {
    let incoming: import("node:http").IncomingMessage | undefined;
    const fail = (error: Error) => {
      clearTimeout(timeout);
      reject(error);
      incoming?.destroy();
      outgoing.destroy();
    };
    const outgoing = request(subscription.endpoint, { method: details.method, headers: details.headers, agent: pushAgent }, (response) => {
      incoming = response;
      let received = 0;
      response.on("data", (chunk: Buffer) => {
        received += chunk.byteLength;
        if (received > 65_536) fail(Object.assign(new Error("Push service response is too large."), { statusCode: response.statusCode }));
      });
      response.on("error", fail);
      response.on("close", () => { if (!response.complete) fail(new Error("Push service response was interrupted.")); });
      response.on("end", () => {
        clearTimeout(timeout);
        if (!response.complete) { fail(new Error("Push service response was interrupted.")); return; }
        const statusCode = response.statusCode ?? 502;
        if (statusCode >= 200 && statusCode < 300) resolve({ statusCode });
        else reject(Object.assign(new Error("Push service rejected delivery."), { statusCode }));
      });
    });
    const timeout = setTimeout(() => fail(new Error("Push delivery timed out.")), options.timeout ?? 10_000);
    outgoing.on("error", fail);
    outgoing.end(details.body);
  });
}
