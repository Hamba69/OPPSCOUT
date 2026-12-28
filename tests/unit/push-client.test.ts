// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "BCNdYgR88xWgik__P3FU7zqqp5Bq0bzh1J54FH55R4iNM-Pzxew0WnI4Wlq8QqXzmsMDSfTjchztYPVSIN4D4zM";
const bytes = (length = 65, fill?: number) => { const raw = atob(KEY.replace(/-/g, "+").replace(/_/g, "/") + "="); return Uint8Array.from({ length }, (_, i) => fill ?? raw.charCodeAt(i)).buffer; };
const subscription = (key = bytes()) => ({ options: { applicationServerKey: key }, unsubscribe: vi.fn().mockResolvedValue(true), toJSON: () => ({ endpoint: "https://push.example/1", keys: {} }) });
const manager = { getSubscription: vi.fn(), subscribe: vi.fn() };
const worker = { register: vi.fn(), getRegistration: vi.fn(), ready: Promise.resolve({ pushManager: manager }) as Promise<unknown> };
const permission = vi.fn();
const fetchMock = vi.fn();
let push: typeof import("@/lib/push-client");

beforeEach(async () => {
  vi.resetAllMocks(); vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", KEY);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: permission });
  vi.stubGlobal("fetch", fetchMock);
  worker.ready = Promise.resolve({ pushManager: manager });
  Object.defineProperty(navigator, "serviceWorker", { value: worker, configurable: true });
  worker.register.mockResolvedValue({}); worker.getRegistration.mockResolvedValue({ pushManager: manager });
  permission.mockResolvedValue("granted"); manager.getSubscription.mockResolvedValue(null); fetchMock.mockResolvedValue({ ok: true, status: 201 });
  push = await import("@/lib/push-client");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("turning on notifications", () => {
  it("subscribes the device and saves it", async () => {
    manager.subscribe.mockResolvedValue(subscription());
    expect(await push.enablePush()).toBe("on");
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/v1/notifications/push");
  });
  it("never hangs when the background worker does not start", async () => {
    vi.useFakeTimers();
    worker.ready = new Promise(() => undefined);
    const result = push.enablePush();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await result).toBe("worker");
    worker.register.mockRejectedValue(new Error("fetch"));
    expect(await push.enablePush()).toBe("worker");
  });
  it("replaces a subscription made with an old key", async () => {
    const old = subscription(bytes(65, 1)); manager.getSubscription.mockResolvedValue(old); manager.subscribe.mockResolvedValue(subscription());
    expect(await push.enablePush()).toBe("on");
    expect(old.unsubscribe).toHaveBeenCalled();
  });
  it("does not leave the device looking switched on when it could not be saved", async () => {
    const fresh = subscription(); manager.subscribe.mockResolvedValue(fresh); fetchMock.mockResolvedValue({ ok: false, status: 409 });
    expect(await push.enablePush()).toBe("profile-needed");
    expect(fresh.unsubscribe).toHaveBeenCalled();
  });
  it("tells a closed permission box from a refusal", async () => {
    permission.mockResolvedValue("default"); expect(await push.enablePush()).toBe("dismissed");
    permission.mockResolvedValue("denied"); expect(await push.enablePush()).toBe("denied");
  });
  it("only reports a device as on when the server has it", async () => {
    manager.getSubscription.mockResolvedValue(subscription());
    expect(await push.deviceIsOn()).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toMatchObject({ recheck: true });
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ data: { subscribed: false } }) }); expect(await push.deviceIsOn()).toBe(false);
    fetchMock.mockResolvedValue({ ok: false, status: 500 }); expect(await push.deviceIsOn()).toBe(false);
  });
});
