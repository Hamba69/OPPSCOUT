import { getRepository } from "@/lib/repository";
import { ResendEmailChannel } from "@/services/notifications/email/resend-email-channel";
import { AfricasTalkingSmsChannel } from "@/services/notifications/sms/africas-talking-sms-channel";
import { runNotificationWorker } from "@/services/notifications/worker";
import { WebPushChannel } from "@/services/notifications/web-push-channel";
import { appUrl } from "@/config/app";
import { RedisUssdInbox, UssdNotificationChannel } from "@/services/notifications/ussd/ussd-notification-channel";

async function main(): Promise<void> {
  const repository = await getRepository();
  const email = new ResendEmailChannel(async (userId) => (await repository.getProfile(userId))?.email ?? null);
  const sms = new AfricasTalkingSmsChannel(async (userId) => (await repository.getProfile(userId))?.phone ?? null);
  const attempts = await runNotificationWorker(repository, { app: new WebPushChannel(repository, undefined, undefined, appUrl()), email, sms, ussd: new UssdNotificationChannel(new RedisUssdInbox()) });
  const failures = attempts.filter((attempt) => attempt.status === "failed");
  console.log(JSON.stringify({ attempts: attempts.length, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
}

void main();
