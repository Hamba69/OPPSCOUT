import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/auth/callback/route";
const mocks = vi.hoisted(() => ({ exchange: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { exchangeCodeForSession: mocks.exchange } }) }));
beforeEach(() => { mocks.exchange.mockResolvedValue({ error: null }); });
describe("auth callback redirect security", () => {
  it.each(["/\n/foreign.example", "/\r/foreign.example", "/\t/foreign.example", "//foreign.example", "/\\foreign.example"])("keeps a hostile next parameter local: %j", async (next) => {
    const url = new URL("https://app.example/auth/callback?code=synthetic"); url.searchParams.set("next", next);
    const response = await GET(new Request(url));
    expect(new URL(response.headers.get("location")!).origin).toBe(url.origin);
  });
  it.each(["/feed", "/dashboard/new", "/reset-password", "/feed?category=job"])("preserves the normal destination %s", async (next) => {
    const url = new URL("https://app.example/auth/callback?code=synthetic"); url.searchParams.set("next", next);
    expect((await GET(new Request(url))).headers.get("location")).toBe(new URL(next, url).href);
  });
});
