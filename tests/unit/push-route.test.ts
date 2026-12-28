import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = { getProfile: vi.fn(), savePushSubscription: vi.fn(), updateProfile: vi.fn() };
vi.mock("@/lib/repository", () => ({ getRepository: async () => repository }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => ({ userId: "user-1" }) }));
vi.mock("@/config/push", () => ({ vapidPublicKey: () => "key" }));

import { POST } from "@/app/api/v1/notifications/push/route";

const send = (extra = {}) => POST(new Request("https://oppscout.test/api/v1/notifications/push", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p".repeat(40), auth: "a".repeat(20) }, ...extra }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  repository.getProfile.mockResolvedValue({ preferredChannel: "email", secondaryChannels: [], notificationsEnabled: false });
});

describe("saving a device for notifications", () => {
  it("turns reminders on when the person asks for notifications", async () => {
    expect((await send()).status).toBe(201);
    expect(repository.updateProfile).toHaveBeenCalledWith("user-1", { preferredChannel: "web", secondaryChannels: [], notificationFrequency: "instant", notificationsEnabled: true });
  });
  it("leaves preferences alone when Settings only checks the device", async () => {
    const response = await send({ recheck: true });
    expect((await response.json()).data.subscribed).toBe(false);
    expect(repository.savePushSubscription).toHaveBeenCalled();
    expect(repository.updateProfile).not.toHaveBeenCalled();
  });
  it("asks for a profile first instead of failing", async () => {
    repository.getProfile.mockResolvedValue(null);
    expect((await send()).status).toBe(409);
    expect(repository.savePushSubscription).not.toHaveBeenCalled();
  });
});
