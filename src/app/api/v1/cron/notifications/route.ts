import { apiHandler, success } from "@/lib/api";
import { claimToday } from "@/lib/daily-lock";
import { getRepository } from "@/lib/repository";
import { notificationChannels } from "@/services/notifications/channels";
import { runNotifications } from "@/services/notifications/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** Leaves time to finish the people already started before the 60-second limit. */
const BUDGET_MS = 40_000;
/** 05:00 to 06:59 UTC: 8 to 10 in the morning in Kampala. */
const OPEN_HOURS = [5, 6];

/**
 * Alerts, closing-date reminders and digests for everyone. Vercel calls this every morning (see vercel.json).
 * There is no secret to set up, so anyone can open the address. That is harmless: it runs once a day, only in the
 * morning, whoever calls it, and does just what the scheduled call would have done. The answer says nothing about people.
 */
export async function GET(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const now = new Date();
    if (!OPEN_HOURS.includes(now.getUTCHours()) || !(await claimToday("notifications", now))) return success({ started: false });
    const repository = await getRepository();
    const run = await runNotifications(repository, notificationChannels(repository), now, BUDGET_MS);
    const count = (status: string): number => run.attempts.filter((attempt) => attempt.status === status).length;
    const reasons = [...new Set(run.attempts.filter((attempt) => attempt.status === "failed").map((attempt) => attempt.reason))];
    // Counts and reasons only, so no one's details reach the logs.
    console.info("Notification run finished.", { people: run.people, sent: count("sent"), inAppOnly: count("delivered"), skipped: count("skipped"), failed: count("failed"), errors: run.errors, notReached: run.notReached, reasons });
    return success({ started: true });
  });
}
