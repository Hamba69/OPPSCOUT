import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), getUserProfile: vi.fn(), findOrganizationIdForDashboardUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: mocks.getUser } }), createBearerClient: vi.fn() }));
vi.mock("@/lib/profile-store", () => mocks);
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), cache: (fn: unknown) => fn }));

import { getPageHomePath } from "@/lib/auth";

const complete = { name: "Grace", educationLevel: "bachelors", fieldOfStudy: "law", location: "Kampala", skills: ["research"], opportunityCategories: ["job"] };
const as = (homeSide?: string) => mocks.getUser.mockResolvedValue({ data: { user: { id: "u", app_metadata: {}, user_metadata: { homeSide } } }, error: null });

beforeEach(() => { vi.resetAllMocks(); mocks.findOrganizationIdForDashboardUser.mockResolvedValue(null); });

describe("where signing in leads", () => {
  it("opens matches for someone with a seeker profile, even if they signed up to post", async () => {
    as("publisher"); mocks.getUserProfile.mockResolvedValue(complete);
    expect(await getPageHomePath()).toBe("/feed");
  });
  it("opens postings for someone who only posts", async () => {
    as("publisher"); mocks.getUserProfile.mockResolvedValue(null);
    expect(await getPageHomePath()).toBe("/dashboard");
  });
  it("opens matches for seekers and for older accounts", async () => {
    as("seeker"); expect(await getPageHomePath()).toBe("/feed");
    as(undefined); expect(await getPageHomePath()).toBe("/feed");
  });
});
