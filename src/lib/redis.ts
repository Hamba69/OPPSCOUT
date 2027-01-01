import { AppError } from "@/core/errors/app-error";

/** Runs commands against the shared short-term store, in order, and returns their results. */
export async function redis(commands: Array<Array<string | number>>): Promise<unknown[]> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new AppError("Short-term storage is not configured.", 503, "REDIS_NOT_CONFIGURED");
  const response = await fetch(`${url.replace(/\/$/, "")}/multi-exec`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(3000),
    body: JSON.stringify(commands.map((command) => command.map(String))),
  });
  const body: unknown = response.ok ? await response.json() : null;
  if (!Array.isArray(body) || body.length !== commands.length || body.some((item) => !item || item.error)) {
    throw new AppError("Short-term storage failed.", 502, "REDIS_ERROR");
  }
  return body.map((item) => (item as { result: unknown }).result);
}
