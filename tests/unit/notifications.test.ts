import { describe, expect, it } from "vitest";

import { DEMO_USER_ID, MemoryRepository } from "@/lib/repository/memory";
import { buildRankedFeed } from "@/services/matching/feed";
import { RecordingNotificationChannel } from "@/services/notifications/recording-channel";
import { runNotificationScheduler } from "@/services/notifications/scheduler";
import { isUserVisibleOpportunity } from "@/services/trust/user-publication-policy";

describe("notification scheduler safeguards", () => {
  it("delivers eligible reminders and deduplicates them for 48 hours", async () => {
    const repository = new MemoryRepository();
    await buildRankedFeed(repository, DEMO_USER_ID);
    const channel = new RecordingNotificationChannel();
    const first = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID);
    expect(first.some((attempt) => attempt.status === "delivered")).toBe(true);
    const second = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID);
    expect(second.every((attempt) => attempt.status === "skipped")).toBe(true);
  });

  it("sends daily digests across opted-in channels", async () => {
    const repository = new MemoryRepository();
    await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "daily", preferredChannel: "web", secondaryChannels: ["sms"] });
    await buildRankedFeed(repository, DEMO_USER_ID);
    const channel = new RecordingNotificationChannel();
    const attempts = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID);
    expect(attempts.map((item) => item.channel)).toEqual(expect.arrayContaining(["app", "sms"]));
    expect(attempts.every((item) => item.triggerKey.startsWith("digest:daily:"))).toBe(true);
  });

  it("sends saved-opportunity change alerts regardless of digest frequency", async () => {
    const repository = new MemoryRepository();
    const matches = await buildRankedFeed(repository, DEMO_USER_ID);
    const match = matches[0];
    expect(match).toBeDefined();
    await repository.saveOpportunity(DEMO_USER_ID, match!.opportunityId);
    await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "weekly", preferredChannel: "web", secondaryChannels: [] });
    await repository.updateOpportunity(match!.opportunityId, { checkedAt: new Date(match!.createdAt.getTime() + 1_000) });
    const channel = new RecordingNotificationChannel();
    const attempts = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID);
    expect(attempts.some((item) => item.triggerKey.includes(":major-change:"))).toBe(true);
  });

  it("tells instant users once about newly published listings, then waits for the next ones", async () => {
    const repository = new MemoryRepository();
    const now = new Date();
    const visible = (await repository.listOpportunities()).filter((item) => isUserVisibleOpportunity(item, now));
    expect(visible.length).toBeGreaterThan(0);
    for (const item of visible) await repository.updateOpportunity(item.id, { reviewedAt: new Date(now.getTime() - 10 * 86_400_000) });
    await repository.updateOpportunity(visible[0]!.id, { reviewedAt: new Date(now.getTime() - 3_600_000) });
    await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "instant", preferredChannel: "web", secondaryChannels: [] });
    const channel = new RecordingNotificationChannel();

    const first = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID, now);
    const summary = first.find((item) => item.triggerKey.startsWith("new-listings:"));
    expect(summary?.status).toBe("delivered");
    const pushed = channel.payloads.find((item) => item.title === "New opportunities on OppScout");
    expect(pushed?.message).toContain("1 new opportunity was added");
    expect(pushed?.message).toContain(visible[0]!.title);

    const later = new Date(now.getTime() + 3 * 3_600_000);
    const second = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID, later);
    expect(second.some((item) => item.triggerKey.startsWith("new-listings:"))).toBe(false);
  });

  it("alerts a new match for a newly published listing that fits the person", async () => {
    const repository = new MemoryRepository();
    const now = new Date();
    await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "instant", preferredChannel: "web", secondaryChannels: [], opportunityCategories: [] });
    const matches = await buildRankedFeed(repository, DEMO_USER_ID, now);
    const fit = matches.find((match) => match.score >= 60);
    expect(fit).toBeDefined();
    for (const item of await repository.listOpportunities()) await repository.updateOpportunity(item.id, { reviewedAt: new Date(now.getTime() - 10 * 86_400_000), deadline: item.deadline && item.deadline > now ? new Date(now.getTime() + 30 * 86_400_000) : item.deadline });
    await repository.updateOpportunity(fit!.opportunityId, { reviewedAt: new Date(now.getTime() - 3_600_000) });
    const channel = new RecordingNotificationChannel();
    const attempts = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID, now);
    const alert = attempts.find((item) => item.triggerKey === `${fit!.opportunityId}:new-match`);
    expect(alert?.status).toBe("delivered");
    expect(channel.payloads.some((item) => item.title === "New match for you" && item.message.startsWith("New on OppScout:"))).toBe(true);
  });

  it("mentions new listings in daily digests instead of sending separate notices", async () => {
    const repository = new MemoryRepository();
    const now = new Date();
    await repository.updateProfile(DEMO_USER_ID, { notificationFrequency: "daily", preferredChannel: "web", secondaryChannels: [] });
    const channel = new RecordingNotificationChannel();
    const attempts = await runNotificationScheduler(repository, { app: channel, email: channel, sms: channel }, DEMO_USER_ID, now);
    expect(attempts.every((item) => item.triggerKey.startsWith("digest:daily:"))).toBe(true);
    expect(attempts.some((item) => item.triggerKey.startsWith("new-listings:"))).toBe(false);
  });
});
