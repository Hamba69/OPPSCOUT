import { expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ listUsers: vi.fn(), updateUserById: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { admin } }) }));

import { validateSignupPassword } from "@/lib/password";
import { setTemporaryPassword, temporaryPassword } from "../../scripts/temp-password";

it("makes passwords the app accepts, and never touches an admin account", async () => {
  for (let i = 0; i < 50; i += 1) expect(validateSignupPassword(temporaryPassword())).toBeNull();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  admin.listUsers.mockResolvedValue({ data: { users: [{ id: "1", email: "a@x.org", app_metadata: {} }, { id: "2", email: "boss@x.org", app_metadata: { role: "admin" } }] }, error: null });
  admin.updateUserById.mockResolvedValue({ error: null });
  await expect(setTemporaryPassword(["boss@x.org"])).rejects.toThrow("admin account");
  expect(admin.updateUserById).not.toHaveBeenCalled();
  expect(await setTemporaryPassword(["A@x.org"])).toContain("Temporary password for a@x.org");
  vi.unstubAllEnvs();
});
