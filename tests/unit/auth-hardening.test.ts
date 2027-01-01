import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireAuth } from "@/lib/auth";
import { createPortalSession, requireAdminPortalApi } from "@/lib/admin-portal";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), limit: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: mocks.getUser } }), createBearerClient: () => ({ auth: { getUser: mocks.getUser } }) }));
vi.mock("@/lib/profile-store", () => ({ findOrganizationIdForDashboardUser: async () => null }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: mocks.limit }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "user-a", email: "a@company.com", app_metadata: { confirmedEmail: "a@company.com" }, user_metadata: { dateOfBirth: "2000-01-01" } } }, error: null });
});
afterEach(() => vi.unstubAllEnvs());
const request = (headers: Record<string, string>, method = "POST") => new Request("https://app.example/api/v1/profile", { method, headers });

describe("authenticated mutation boundaries", () => {
  it("keeps an account's rate bucket stable when forwarded IP changes", async () => {
    await requireAuth(request({ "x-forwarded-for": "192.0.2.1" }));
    await requireAuth(request({ "x-forwarded-for": "192.0.2.2" }));
    expect(mocks.limit.mock.calls).toEqual([["user", "user-a"], ["user", "user-a"]]);
  });
  it.each([{ origin: "https://foreign.example" }, { origin: "null" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { referer: "https://foreign.example/page" }])("rejects a foreign cookie mutation: %j", async (headers) => {
    await expect(requireAuth(request(headers as Record<string, string>))).rejects.toMatchObject({ status: 403 });
  });
  it.each([{ origin: "https://app.example" }, { "sec-fetch-site": "same-origin" }, {}, { referer: "https://app.example/profile" }])("preserves same-origin and nonbrowser callers: %j", async (headers) => {
    await expect(requireAuth(request(headers as Record<string, string>))).resolves.toMatchObject({ userId: "user-a" });
  });
  it("retains cross-origin bearer authentication", async () => {
    await expect(requireAuth(request({ authorization: "Bearer synthetic-token", origin: "https://client.example" }))).resolves.toMatchObject({ userId: "user-a" });
    expect(mocks.getUser).toHaveBeenCalledWith("synthetic-token");
  });
  it("refuses people who have not confirmed their email, except where they can manage their account", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-a", email: "a@company.com", app_metadata: {}, user_metadata: { dateOfBirth: "2000-01-01", confirmedEmail: "a@company.com" } } }, error: null });
    await expect(requireAuth(request({}))).rejects.toMatchObject({ status: 403, code: "EMAIL_NOT_CONFIRMED" });
    await expect(requireAuth(request({}), { allowUnconfirmed: true })).resolves.toMatchObject({ userId: "user-a" });
  });
  it("does not fall back to cookies after an invalid bearer", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("Invalid") });
    await expect(requireAuth(request({ authorization: "Bearer invalid", cookie: "session=x", origin: "https://foreign.example" }))).rejects.toMatchObject({ status: 401 });
  });
  it("also rejects a foreign admin cookie mutation", () => {
    vi.stubEnv("ADMIN_PORTAL_SESSION_SECRET", Buffer.alloc(32, 4).toString("base64url"));
    expect(() => requireAdminPortalApi(request({ cookie: `__Host-oppscout_admin=${createPortalSession()}`, origin: "https://foreign.example" }))).toThrow();
  });
});
