import { afterEach, describe, expect, it, vi } from "vitest";

import { DEMO_USER_ID, MemoryRepository } from "@/lib/repository/memory";
import { RecordingNotificationChannel } from "@/services/notifications/recording-channel";
import { runNotificationScheduler } from "@/services/notifications/scheduler";
import { runNotifications } from "@/services/notifications/worker";

const HOUR = 3_600_000;

afterEach(() => { vi.restoreAllMocks(); });

/** One saved listing closing at `closes`; every other listing is far from closing and not new. */
async function withSaved(closes: Date, now: Date, changes: Record<string, unknown> = {}) {
  const repository = new MemoryRepository();
  const [listing, ...others] = await repository.listOpportunities();
  for (const other of others) await repository.deleteOpportunity(other.id);
  await repository.updateOpportunity(listing!.id, { deadline: closes, reviewedAt: new Date(now.getTime() - 20 * 24 * HOUR), checkedAt: new Date(now.getTime() - HOUR), verificationStatus: "verified", status: "open", ...changes });
  await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "weekly", preferredChannel: "web", secondaryChannels: [] });
  const saved = await repository.saveOpportunity(DEMO_USER_ID, listing!.id);
  return { repository, id: listing!.id, savedId: saved.id };
}

describe("daily notification run", () => {
  it("reminds at 7 days, 3 days and 1 day before a saved listing closes, once each", async () => {
    const now = new Date();
    const closes = new Date(now.getTime() + 160 * HOUR);
    const { repository } = await withSaved(closes, now);
    const channel = new RecordingNotificationChannel();
    const windows: string[] = [];
    // The store stamps each notice with the real time, so step the clock with it.
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let day = 0; day < 7; day += 1) {
      const morning = new Date(now.getTime() + day * 24 * HOUR);
      vi.setSystemTime(morning);
      const attempts = await runNotificationScheduler(repository, { app: channel }, DEMO_USER_ID, morning);
      windows.push(...attempts.filter((item) => item.triggerKey.includes(":deadline:")).map((item) => item.triggerKey.split(":").pop()!));
    }
    vi.useRealTimers();
    expect(windows).toEqual(["168", "72", "24"]);
    expect(channel.payloads.some((item) => /closes (in \d days|tomorrow|today)/.test(item.message))).toBe(true);
    expect(channel.payloads.some((item) => /hours/.test(item.message))).toBe(false);
  });

  it("reminds about a saved listing that is not one of the person's matches", async () => {
    const now = new Date();
    const { repository, id } = await withSaved(new Date(now.getTime() + 60 * HOUR), now, { eligibility: { minimumAge: 99 } });
    const attempts = await runNotificationScheduler(repository, { app: new RecordingNotificationChannel() }, DEMO_USER_ID, now);
    expect(attempts.map((item) => item.triggerKey)).toContain(`${id}:deadline:72`);
  });

  it("does not remind someone who has already applied", async () => {
    const now = new Date();
    const { repository, savedId } = await withSaved(new Date(now.getTime() + 60 * HOUR), now);
    await repository.updateSaved(DEMO_USER_ID, savedId, "applied");
    const attempts = await runNotificationScheduler(repository, { app: new RecordingNotificationChannel() }, DEMO_USER_ID, now);
    expect(attempts.some((item) => item.triggerKey.includes(":deadline:"))).toBe(false);
  });

  it("never links an alert to a match that is not stored, which the database rejects", async () => {
    const repository = new MemoryRepository();
    const create = vi.spyOn(repository, "createNotification");
    await runNotificationScheduler(repository, { app: new RecordingNotificationChannel() }, DEMO_USER_ID);
    expect(create).toHaveBeenCalled();
    expect(create.mock.calls.every(([input]) => input.matchId === null)).toBe(true);
  });

  it("falls back to app notifications when the chosen channel is not set up", async () => {
    const repository = new MemoryRepository();
    await repository.updateProfile(DEMO_USER_ID, { preferredChannel: "email", secondaryChannels: ["sms"] });
    const attempts = await runNotificationScheduler(repository, { app: new RecordingNotificationChannel() }, DEMO_USER_ID);
    expect(attempts.some((item) => item.status === "delivered")).toBe(true);
    expect(attempts.every((item) => !item.channel || item.channel === "app")).toBe(true);
  });

  it("keeps going when one person's run fails, and stops when time is up", async () => {
    const repository = new MemoryRepository();
    const listSaved = repository.listSaved.bind(repository);
    vi.spyOn(repository, "listSaved").mockImplementation((userId) => userId === DEMO_USER_ID ? Promise.reject(new Error("database")) : listSaved(userId));
    const run = await runNotifications(repository, { app: new RecordingNotificationChannel() });
    expect(run).toMatchObject({ errors: 1, notReached: 0 });
    expect(run.people).toBeGreaterThan(1);
    expect((await runNotifications(repository, { app: new RecordingNotificationChannel() }, new Date(), 0)).notReached).toBeGreaterThan(0);
  });
});
