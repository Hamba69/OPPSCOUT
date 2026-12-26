import { loadEnvConfig } from "@next/env";

import { getRepository } from "@/lib/repository";
import { configuredChannels, notificationChannels } from "@/services/notifications/channels";
import { runNotifications } from "@/services/notifications/worker";

loadEnvConfig(process.cwd());

/** The daily notification run. by hand. The live site does this itself every morning (vercel.json). */
async function main(): Promise<void> {
  const missing = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"].filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error(`Nothing was sent. Missing settings: ${missing.join(", ")}`);
  const repository = await getRepository();
  const { attempts, ...run } = await runNotifications(repository, notificationChannels(repository));
  const count = (status: string): number => attempts.filter((attempt) => attempt.status === status).length;
  const reasons = [...new Set(attempts.filter((attempt) => attempt.status === "failed").map((attempt) => attempt.reason))];
  // Counts and reasons only, so no one's details reach the logs.
  console.log(JSON.stringify({ channels: configuredChannels(), ...run, sent: count("sent"), inAppOnly: count("delivered"), skipped: count("skipped"), failed: count("failed"), reasons }, null, 2));
  // One unreachable phone is normal. Fail only when something is wrong for everyone, or a person's run broke.
  if (run.errors || (count("failed") && !count("sent") && !count("delivered"))) process.exitCode = 1;
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
