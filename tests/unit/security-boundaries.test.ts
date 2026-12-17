import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError } from "@/core/errors/app-error";
import { apiHandler } from "@/lib/api";
import { hasDocumentSignature } from "@/lib/documents";
import { parseJson } from "@/lib/validation";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifyUssdPin } from "@/ussd/auth";

vi.mock("@/services/monitoring/metrics", () => ({ recordApiSample: vi.fn() }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("security boundary regressions", () => {
  it.each([401, 403, 429, 500])("never caches an API error (%i)", async (status) => {
    const response = await apiHandler(new Request("https://app.example/api/v1/profile"), async () => {
      throw status === 500 ? new Error("sensitive upstream diagnostic") : new AppError("Denied", status, "DENIED");
    });
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await response.text()).not.toContain("sensitive upstream diagnostic");
  });

  it("rejects oversized JSON even without Content-Length", async () => {
    const request = new Request("https://app.example/api", { method: "POST", body: JSON.stringify({ value: "x".repeat(1_048_576) }) });
    await expect(parseJson(request, z.object({ value: z.string() }))).rejects.toMatchObject({ status: 413 });
  });
  it("rejects oversized collections before schema validation", async () => {
    const parse = vi.fn();
    const schema = z.object({ values: z.array(z.string().superRefine(parse)).max(50) });
    const request = new Request("https://app.example/api", { method: "POST", body: JSON.stringify({ values: Array(201).fill("x") }) });
    const error = await parseJson(request, schema).then(() => null, (failure: unknown) => failure);
    expect(error).toMatchObject({ status: 413 });
    expect(parse).not.toHaveBeenCalled();
  });

  it("preserves valid JSON and existing malformed JSON errors", async () => {
    expect(await parseJson(new Request("https://app.example/api", { method: "POST", body: '{"value":"Kampala"}' }), z.object({ value: z.string() }))).toEqual({ value: "Kampala" });
    await expect(parseJson(new Request("https://app.example/api", { method: "POST", body: "{" }), z.object({}))).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it.each(Array.from({ length: 8 }, (_, i) => i))("rejects a PNG signature truncated to %i bytes", (length) => {
    expect(hasDocumentSignature(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10].slice(0, length)), ".png")).toBe(false);
  });
  it("retains valid file signatures", () => {
    expect(hasDocumentSignature(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ".png")).toBe(true);
    expect(hasDocumentSignature(new TextEncoder().encode("%PDF-1.7"), ".pdf")).toBe(true);
  });
  it("fails closed on corrupt USSD PIN hashes", () => {
    expect(verifyUssdPin("1234", "salt:zz")).toBe(false);
  });
  it.each([null, 0, -1, 1.5, "1", undefined])("fails closed on an invalid rate counter %s", async (counter) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "synthetic");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([{ result: counter }, { result: 1 }])));
    await expect(enforceRateLimit("user", "user-a")).rejects.toMatchObject({ code: "RATE_LIMIT_STORE_ERROR" });
  });
});
