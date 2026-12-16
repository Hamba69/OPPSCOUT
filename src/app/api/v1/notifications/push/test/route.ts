import { appUrl } from "@/config/app";
import { vapidDetails } from "@/config/push";
import { AppError } from "@/core/errors/app-error";
import { apiHandler, success } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getRepository } from "@/lib/repository";
import { WebPushChannel } from "@/services/notifications/web-push-channel";

/** Sends a test notification to the signed-in person's own devices, so they can see notifications work. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const auth = await requireAuth(request);
    const vapid = vapidDetails();
    if (!vapid) throw new AppError("Phone notifications are not set up yet.", 503, "PUSH_NOT_CONFIGURED");
    const repository = await getRepository();
    const devices = await repository.listPushSubscriptions(auth.userId);
    if (!devices.length) throw new AppError("Turn on notifications on this device first.", 409, "PUSH_NOT_SUBSCRIBED");
    const channel = new WebPushChannel(repository, vapid, undefined, appUrl());
    const status = await channel.send({
      userId: auth.userId,
      message: "Notifications are on. We'll tell you about strong matches and closing dates.",
      priority: "normal",
      url: "/feed",
    }).catch(() => { throw new AppError("We could not reach this device. Try turning notifications off and on again.", 502, "PUSH_FAILED"); });
    return success({ status });
  });
}
