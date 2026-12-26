import "server-only";

import { AppError } from "@/core/errors/app-error";

/** True for the first caller today, false for everyone after. Kept in Upstash, which already counts requests. */
export async function claimToday(job: string, now = new Date()): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new AppError("The daily job is not configured.", 503, "DAILY_LOCK_NOT_CONFIGURED");
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(3000),
    body: JSON.stringify(["SET", `daily:${job}:${now.toISOString().slice(0, 10)}`, "1", "NX", "EX", 172_800]),
  });
  const body = await response.json().catch(() => null) as { result?: unknown; error?: string } | null;
  // Anything but a clear answer counts as a failure: running twice would alert everyone twice.
  if (!response.ok || !body || body.error || (body.result !== "OK" && body.result !== null)) throw new AppError("The daily job could not start.", 502, "DAILY_LOCK_ERROR");
  return body.result === "OK";
}
