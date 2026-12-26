import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/v1/cron/notifications/route";
import { setRepositoryForTests } from "@/lib/repository";
import { MemoryRepository } from "@/lib/repository/memory";

const call = async () => { const response = await GET(new Request("https://oppscout.example/api/v1/cron/notifications")); return { status: response.status, text: await response.text() }; };
let repository: MemoryRepository;
let keys: Set<string>;

beforeEach(() => {
  repository = new MemoryRepository();
  setRepositoryForTests(repository);
  keys = new Set();
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test");
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const [command, key] = JSON.parse(String(init.body)) as string[];
    if (command !== "SET") return Response.json({ result: null });
    const first = !keys.has(key!); keys.add(key!);
    return Response.json({ result: first ? "OK" : null });
  }));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-12T05:20:00Z"));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); setRepositoryForTests(undefined); });

describe("daily notification address", () => {
  it("runs once a day however many times it is opened, and again the next morning", async () => {
    const profiles = vi.spyOn(repository, "listProfiles");
    expect((await call()).text).toContain('"started":true');
    expect((await call()).text).toContain('"started":false');
    expect(profiles).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2027-01-13T05:20:00Z"));
    expect((await call()).text).toContain('"started":true');
  });
  it("does nothing outside the morning", async () => {
    vi.setSystemTime(new Date("2027-01-12T14:00:00Z"));
    expect((await call()).text).toContain('"started":false');
    expect(keys.size).toBe(0);
  });
  it("does not run if it cannot be sure it is the first today", async () => {
    const profiles = vi.spyOn(repository, "listProfiles");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "down" }, { status: 500 })));
    expect((await call()).status).toBe(502);
    expect(profiles).not.toHaveBeenCalled();
  });
});
