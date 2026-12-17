import { AppError } from "@/core/errors/app-error";

/** Cookie mutations must not originate in another browser origin. */
export function requireBrowserMutationOrigin(request: Request): void {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) return;
  const expected = new URL(request.url).origin;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  let allowed = true;
  if (origin !== null) allowed = origin === expected;
  else if (site === "cross-site" || site === "same-site") allowed = false;
  else if (request.headers.has("referer")) {
    try { allowed = new URL(request.headers.get("referer")!).origin === expected; }
    catch { allowed = false; }
  }
  // Headerless nonbrowser clients remain supported. Existing stricter route checks still apply.
  if (!allowed) throw new AppError("Request origin is not allowed.", 403, "ORIGIN_REQUIRED");
}
