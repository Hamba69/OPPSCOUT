import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: { code: string; message: string } | null };
const state = vi.hoisted(() => ({ updates: [] as unknown[], insert: null as unknown, inserted: [] as Record<string, unknown>[] }));
vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: () => ({ from: () => ({
  update: () => ({ eq: () => ({ select: async () => state.updates.shift() }) }),
  insert: (row: Record<string, unknown>) => { state.inserted.push(row); return { select: () => ({ single: async () => state.insert }) }; },
}) }) }));

import { SupabaseRepository } from "@/lib/repository/supabase";

const input = { userId: "u1", endpoint: "https://push.example.com/1", p256dh: "k", auth: "a", userAgent: null };
const row = { ...input, id: "d1", createdAt: "2026-12-29T10:00:00", lastUsedAt: null };
const ok = (data: unknown): Result => ({ data, error: null });
const fail = (code: string): Result => ({ data: null, error: { code, message: "private detail" } });

beforeEach(() => { state.updates = []; state.inserted = []; vi.spyOn(console, "error").mockImplementation(() => undefined); });

describe("saving a device in the database", () => {
  it("adds a new device with its own id, so the table needs no default", async () => {
    state.updates = [ok([])]; state.insert = ok(row);
    expect((await new SupabaseRepository().savePushSubscription(input)).id).toBe("d1");
    expect(state.inserted[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("updates a device it already knows instead of adding it twice", async () => {
    state.updates = [ok([row])];
    await new SupabaseRepository().savePushSubscription(input);
    expect(state.inserted).toHaveLength(0);
  });
  it("copes with two taps at once", async () => {
    state.updates = [ok([]), ok([row])]; state.insert = fail("23505");
    expect((await new SupabaseRepository().savePushSubscription(input)).id).toBe("d1");
  });
  it("reports only the database's code when it fails", async () => {
    state.updates = [ok([])]; state.insert = fail("42501");
    await expect(new SupabaseRepository().savePushSubscription(input)).rejects.toMatchObject({ code: "PUSH_SAVE_FAILED", details: { databaseCode: "42501" }, message: expect.not.stringContaining("private") });
  });
});
