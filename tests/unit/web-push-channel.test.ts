import { describe, expect, it, vi } from "vitest";

import { DEMO_USER_ID, MemoryRepository } from "@/lib/repository/memory";
import { pushMessage, WebPushChannel, type PushSender } from "@/services/notifications/web-push-channel";

const vapid = { subject: "mailto:test@example.com", publicKey: "public", privateKey: "private" };
const device = (endpoint: string) => ({ userId: DEMO_USER_ID, endpoint, p256dh: "p256dh-key-0000000000", auth: "auth-secret", userAgent: null });

describe("web push channel", () => {
  it.each(["https://127.0.0.1/private", "https://[::1]/private", "https://localhost/private", "https://user:pass@push.example/a"])("never sends to an unsafe stored endpoint %s", async (endpoint) => {
    const repository = new MemoryRepository();
    await repository.savePushSubscription(device(endpoint));
    const sender = vi.fn<PushSender>().mockResolvedValue({ statusCode: 201 });
    await expect(new WebPushChannel(repository, vapid, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "normal" })).rejects.toThrow();
    expect(sender).not.toHaveBeenCalled();
  });
  it("turns email-style text into a short push that opens the opportunity", () => {
    const message = pushMessage({
      userId: DEMO_USER_ID,
      message: "Data Analyst closes in about 24 hours. Review it now: https://oppscout-delta.vercel.app/opportunity/abc · Preferences: https://oppscout-delta.vercel.app/settings",
      priority: "normal",
      url: "https://oppscout-delta.vercel.app/opportunity/abc",
    }, "https://oppscout-delta.vercel.app");
    expect(message.body).toBe("Data Analyst closes in about 24 hours. Review it now");
    expect(message.url).toBe("/opportunity/abc");
    expect(message.title).toBe("OppScout reminder");
  });

  it("pushes to every device the person turned on", async () => {
    const repository = new MemoryRepository();
    await repository.savePushSubscription(device("https://push.example/a"));
    await repository.savePushSubscription(device("https://push.example/b"));
    const sender = vi.fn<PushSender>().mockResolvedValue({ statusCode: 201 });
    const status = await new WebPushChannel(repository, vapid, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "high" });
    expect(status).toBe("sent");
    expect(sender).toHaveBeenCalledTimes(2);
    expect(sender.mock.calls[0]![2]).toMatchObject({ urgency: "high", vapidDetails: vapid });
    expect(JSON.parse(sender.mock.calls[0]![1])).toMatchObject({ body: "Hello", url: "/feed" });
  });

  it("removes devices the push service reports as gone and keeps the in-app notice", async () => {
    const repository = new MemoryRepository();
    await repository.savePushSubscription(device("https://push.example/gone"));
    const sender = vi.fn<PushSender>().mockRejectedValue(Object.assign(new Error("Gone"), { statusCode: 410 }));
    const status = await new WebPushChannel(repository, vapid, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "normal" });
    expect(status).toBe("delivered");
    expect(await repository.listPushSubscriptions(DEMO_USER_ID)).toEqual([]);
  });

  it("reports a failure when no device could be reached", async () => {
    const repository = new MemoryRepository();
    await repository.savePushSubscription(device("https://push.example/down"));
    const sender = vi.fn<PushSender>().mockRejectedValue(Object.assign(new Error("Server error"), { statusCode: 500 }));
    await expect(new WebPushChannel(repository, vapid, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "normal" })).rejects.toThrow();
  });

  it("still counts the in-app notice when push is not set up or the person has no devices", async () => {
    const repository = new MemoryRepository();
    const sender = vi.fn<PushSender>();
    expect(await new WebPushChannel(repository, null, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "normal" })).toBe("delivered");
    expect(await new WebPushChannel(repository, vapid, sender).send({ userId: DEMO_USER_ID, message: "Hello", priority: "normal" })).toBe("delivered");
    expect(sender).not.toHaveBeenCalled();
  });
});
