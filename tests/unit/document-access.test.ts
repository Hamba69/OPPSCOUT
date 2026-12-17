import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/documents/[id]/download/route";
import { POST } from "@/app/api/v1/profile/documents/[id]/complete/route";

const mocks = vi.hoisted(() => ({ row: {} as Record<string, unknown>, userId: "user-a", role: "user", signed: vi.fn(), download: vi.fn(), update: vi.fn(), filters: [] as Array<[string, unknown]> }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => ({ userId: mocks.userId, role: mocks.role }), requireRole: vi.fn() }));
vi.mock("@/services/monitoring/metrics", () => ({ recordApiSample: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: () => ({
  from: () => {
    const query = { select: () => query, eq: (field: string, value: unknown) => { mocks.filters.push([field, value]); return query; }, maybeSingle: async () => ({ data: mocks.filters.every(([field, value]) => mocks.row[field] === value) ? mocks.row : null, error: null }), update: mocks.update };
    return query;
  }, storage: { from: () => ({ createSignedUrl: mocks.signed, download: mocks.download }) },
}) }));
beforeEach(() => {
  vi.clearAllMocks(); mocks.filters = []; mocks.userId = "user-a"; mocks.role = "user";
  mocks.row = { id: "doc-a", ownerId: "user-a", ownerType: "user", status: "ready", storagePath: "research/user-a/doc-a/original.pdf", originalFileName: "paper.pdf" };
  mocks.signed.mockResolvedValue({ data: { signedUrl: "https://storage.example/synthetic" }, error: null });
});
const context = { params: Promise.resolve({ id: "doc-a" }) };
const request = new Request("https://app.example/api/v1/documents/doc-a/download");
describe("private document access", () => {
  it.each(["pending", "rejected"])("never signs a URL for a %s file", async (status) => {
    mocks.row.status = status;
    expect((await GET(request, context)).status).toBe(404);
    expect(mocks.signed).not.toHaveBeenCalled();
  });
  it("does not expose another person's ready file", async () => {
    mocks.userId = "user-b";
    expect((await GET(request, context)).status).toBe(404);
    expect(mocks.signed).not.toHaveBeenCalled();
  });
  it.each(["user", "admin"])("retains a ready file download for %s", async (role) => {
    mocks.role = role;
    expect((await GET(request, context)).status).toBe(200);
    expect(mocks.signed).toHaveBeenCalledWith(mocks.row.storagePath, 60, { download: "paper.pdf" });
  });
  it("does not complete a document owned by an organisation with a matching ID", async () => {
    mocks.row.ownerType = "organization";
    expect((await POST(new Request(request.url, { method: "POST" }), context)).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
