import { describe, expect, it } from "vitest";
import { databaseSecurityProblems, type SecuritySnapshot } from "../../scripts/lib/rls-check";

const snapshot = (): SecuritySnapshot => ({ tables: [{ table_name: "UserProfile", row_security_enabled: true }, { table_name: "PushSubscription", row_security_enabled: true }], policies: [], storagePolicies: [], exposedViews: [], exposedDefiners: [], buckets: [{ id: "profile-documents", public: false, file_size_limit: 5_242_880, allowed_mime_types: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.oasis.opendocument.text", "image/jpeg", "image/png"] }] });
const required = ["UserProfile", "PushSubscription"];
describe("database security verification", () => {
  it("accepts server-only data and private storage", () => expect(databaseSecurityProblems(snapshot(), required)).toEqual([]));
  it("requires newly added model tables", () => { const state = snapshot(); state.tables.pop(); expect(databaseSecurityProblems(state, required).join()).toContain("PushSubscription"); });
  it("rejects disabled RLS", () => { const state = snapshot(); state.tables[0]!.row_security_enabled = false; expect(databaseSecurityProblems(state, required).join()).toContain("RLS disabled"); });
  it.each(["public", "anon", "authenticated", "inherited_browser_role"])("rejects object policies for %s", (role) => { const state = snapshot(); state.storagePolicies.push({ policy_name: "unexpected", roles: [role] }); expect(databaseSecurityProblems(state, required)).not.toEqual([]); });
  it("rejects public or unbounded document storage", () => { const state = snapshot(); state.buckets[0]!.public = true; state.buckets[0]!.file_size_limit = null; expect(databaseSecurityProblems(state, required)).toHaveLength(2); });
  it("rejects exposed views and privileged RPCs", () => { const state = snapshot(); state.exposedViews.push({ name: "private_data" }); state.exposedDefiners.push({ name: "privileged_rpc" }); expect(databaseSecurityProblems(state, required)).toHaveLength(2); });
});
