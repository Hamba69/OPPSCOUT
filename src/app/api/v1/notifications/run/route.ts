import { requireAdminPortalApi } from "@/lib/admin-portal";
import { AppError } from "@/core/errors/app-error";
import { apiHandler, success } from "@/lib/api";
import { getRepository, isMemoryDataMode } from "@/lib/repository";
import { RecordingNotificationChannel } from "@/services/notifications/recording-channel";
import { notificationChannels } from "@/services/notifications/channels";
import { runNotificationScheduler } from "@/services/notifications/scheduler";
import { MemoryUssdInbox, UssdNotificationChannel } from "@/services/notifications/ussd/ussd-notification-channel";

export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    requireAdminPortalApi(request);
    const repository = await getRepository();
    const channel = new RecordingNotificationChannel();
    const channels = isMemoryDataMode()
      ? { app: channel, email: channel, sms: channel, ussd: new UssdNotificationChannel(new MemoryUssdInbox()) }
      : notificationChannels(repository);
    const userId = new URL(request.url).searchParams.get("userId");
    if (!userId) throw new AppError("Choose a user to run notifications.", 400, "USER_REQUIRED");
    return success(await runNotificationScheduler(repository, channels, userId));
  });
}
