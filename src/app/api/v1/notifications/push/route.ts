import { z } from "zod";

import { vapidPublicKey } from "@/config/push";
import { AppError } from "@/core/errors/app-error";
import { apiHandler, success } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getRepository } from "@/lib/repository";
import { parseJson } from "@/lib/validation";
import { isPushEndpoint } from "@/lib/push-endpoint";

// The JSON a browser's PushSubscription turns into. Push services only ever hand out https endpoints.
const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000).refine(isPushEndpoint, "Use a public HTTPS push service endpoint."),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(16).max(200), auth: z.string().min(8).max(100) }),
});

const removeSchema = z.object({ endpoint: z.string().url().max(1000) });

/** Saves this device for push and makes sure app notifications are among the person's channels. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const auth = await requireAuth(request);
    if (!vapidPublicKey()) throw new AppError("Phone notifications are not set up yet.", 503, "PUSH_NOT_CONFIGURED");
    const input = await parseJson(request, subscriptionSchema);
    const repository = await getRepository();
    await repository.savePushSubscription({
      userId: auth.userId,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
    const profile = await repository.getProfile(auth.userId);
    if (profile) {
      const usesApp = profile.preferredChannel === "web" || profile.secondaryChannels.includes("web");
      if (!usesApp || !profile.notificationsEnabled) {
        await repository.updateProfile(auth.userId, {
          secondaryChannels: usesApp ? profile.secondaryChannels : [...profile.secondaryChannels, "web"],
          notificationsEnabled: true,
        });
      }
    }
    return success({ subscribed: true }, 201);
  });
}

/** Forgets this device. Other devices keep their notifications. */
export async function DELETE(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const auth = await requireAuth(request);
    const input = await parseJson(request, removeSchema);
    await (await getRepository()).deletePushSubscription(input.endpoint, auth.userId);
    return success({ subscribed: false });
  });
}
