import { EventEmitter } from "node:events";
import type { IncomingMessage } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendPushNotification } from "@/services/notifications/push-transport";
import { pushAgent } from "@/lib/push-endpoint";

const mocks = vi.hoisted(() => ({ request: vi.fn(), details: vi.fn() }));
vi.mock("node:https", async (original) => ({ ...await original<typeof import("node:https")>(), request: mocks.request }));
vi.mock("web-push", () => ({ generateRequestDetails: mocks.details }));
const subscription = { endpoint: "https://push.example/device", keys: { p256dh: "synthetic", auth: "synthetic" } };
let outgoing: EventEmitter & { end: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
let callback: (response: IncomingMessage) => void;
function response(statusCode: number) {
  const incoming = Object.assign(new EventEmitter(), { statusCode, complete: false, destroyed: false, destroy: vi.fn() });
  incoming.destroy.mockImplementation(() => { if (!incoming.destroyed) { incoming.destroyed = true; incoming.emit("close"); } });
  callback(incoming as unknown as IncomingMessage);
  return incoming;
}
beforeEach(() => {
  vi.clearAllMocks();
  outgoing = Object.assign(new EventEmitter(), { end: vi.fn(), destroy: vi.fn() });
  mocks.request.mockImplementation((_url, _options, onResponse) => { callback = onResponse; return outgoing; });
  mocks.details.mockReturnValue({ method: "POST", headers: { Authorization: "synthetic-vapid", TTL: 123 }, body: Buffer.from([1, 2, 3]) });
});
afterEach(() => vi.useRealTimers());
describe("bounded push transport", () => {
  it("preserves the encrypted payload, generated headers and original TLS hostname", async () => {
    const pending = sendPushNotification(subscription, "message", { TTL: 123 });
    expect(mocks.details).toHaveBeenCalledWith(subscription, "message", { TTL: 123 });
    expect(mocks.request).toHaveBeenCalledWith(subscription.endpoint, { method: "POST", headers: { Authorization: "synthetic-vapid", TTL: 123 }, agent: pushAgent }, expect.any(Function));
    expect(outgoing.end).toHaveBeenCalledWith(Buffer.from([1, 2, 3]));
    const incoming = response(201);
    incoming.emit("data", Buffer.alloc(65_536)); incoming.complete = true; incoming.emit("end");
    await expect(pending).resolves.toEqual({ statusCode: 201 });
  });
  it.each([302, 404, 410, 500])("does not follow redirects and retains HTTP status %i", async (statusCode) => {
    const pending = sendPushNotification(subscription, "message", {});
    const incoming = response(statusCode); incoming.complete = true; incoming.emit("end");
    await expect(pending).rejects.toMatchObject({ statusCode });
    expect(mocks.request).toHaveBeenCalledOnce();
  });
  it("bounds response size while retaining gone-device cleanup status", async () => {
    const pending = sendPushNotification(subscription, "message", {});
    const incoming = response(410); incoming.emit("data", Buffer.alloc(65_537));
    await expect(pending).rejects.toMatchObject({ statusCode: 410 });
    expect(outgoing.destroy).toHaveBeenCalled(); expect(incoming.destroy).toHaveBeenCalled();
  });
  it.each([false, true])("times out stalled delivery (headers received: %s)", async (headersReceived) => {
    vi.useFakeTimers();
    const pending = sendPushNotification(subscription, "message", { timeout: 100 });
    const failure = expect(pending).rejects.toThrow("timed out");
    if (headersReceived) response(201);
    await vi.advanceTimersByTimeAsync(100);
    await failure;
    expect(outgoing.destroy).toHaveBeenCalled();
  });
  it("rejects a truncated successful response", async () => {
    const pending = sendPushNotification(subscription, "message", {});
    response(201).emit("close");
    await expect(pending).rejects.toThrow("interrupted");
  });
});
