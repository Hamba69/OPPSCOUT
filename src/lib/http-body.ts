import { AppError, ValidationError } from "@/core/errors/app-error";

export const JSON_BODY_LIMIT = 1_048_576;

/** Bound schema work as well as wire size. Current API collections allow at most 50 entries. */
function assertJsonBudget(value: unknown): void {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  let nodes = 0;
  while (pending.length) {
    const current = pending.pop()!;
    if (++nodes > 10_000 || current.depth > 20 || (Array.isArray(current.value) && current.value.length > 200)) {
      throw new AppError("Request structure is too large.", 413, "BODY_TOO_LARGE");
    }
    if (current.value !== null && typeof current.value === "object") {
      const children = Object.values(current.value);
      if (nodes + pending.length + children.length > 10_000) throw new AppError("Request structure is too large.", 413, "BODY_TOO_LARGE");
      for (const child of children) pending.push({ value: child, depth: current.depth + 1 });
    }
  }
}

/** Count bytes before decoding. Content-Length is only an early rejection hint. */
export async function readLimitedText(
  input: Pick<Request | Response, "body" | "headers">,
  maximumBytes: number,
  tooLarge = () => new AppError("Request body is too large.", 413, "BODY_TOO_LARGE"),
): Promise<string> {
  if (Number(input.headers.get("content-length")) > maximumBytes) {
    void input.body?.cancel().catch(() => undefined);
    throw tooLarge();
  }
  if (!input.body) return "";
  const reader = input.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maximumBytes) {
        void reader.cancel().catch(() => undefined);
        throw tooLarge();
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    const value: unknown = JSON.parse(await readLimitedText(request, JSON_BODY_LIMIT));
    assertJsonBudget(value);
    return value;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new ValidationError("Request body must be valid JSON.");
  }
}
