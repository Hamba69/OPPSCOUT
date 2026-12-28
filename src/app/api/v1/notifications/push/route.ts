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
  // Settings checking a device that is already on, rather than someone tapping "Turn on".
  recheck: z.boolean().optional(),
});

const removeSchema = z.object({ endpoint: z.string().url().max(1000) });

/** Saves this device for push and switches the person's alerts to phone notifications. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const auth = await requireAuth(request);
    if (!vapidPublicKey()) throw new AppError("Phone notifications are not set up yet.", 503, "PUSH_NOT_CONFIGURED");
    const input = await parseJson(request, subscriptionSchema);
    const repository = await getRepository();
    // A device belongs to a profile, and someone who has just signed up may not have saved theirs yet.
    const profile = await repository.getProfile(auth.userId);
    if (!profile) throw new AppError("Save your profile first, then turn on notifications.", 409, "PROFILE_REQUIRED");
    await repository.savePushSubscription({
      userId: auth.userId,
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
    // A check only reports; it must never switch alerts back on for someone who turned them off.
    if (input.recheck) return success({ subscribed: profile.notificationsEnabled }, 201);
    // One switch, no options: alerts go to the phone, as they happen. USSD alerts are managed in the USSD menu, so they stay.
    const usesUssd = profile.preferredChannel === "ussd" || profile.secondaryChannels.includes("ussd");
    await repository.updateProfile(auth.userId, {
      preferredChannel: "web",
      secondaryChannels: usesUssd ? ["ussd"] : [],
      notificationFrequency: "instant",
      notificationsEnabled: true,
    });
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
