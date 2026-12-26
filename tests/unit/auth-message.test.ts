import { describe, expect, it } from "vitest";

import { authErrorMessage, isUnconfirmedEmail } from "@/lib/auth-message";

describe("sign-in messages", () => {
  it("explains common failures in plain words", () => {
    expect(authErrorMessage({ message: "Invalid login credentials" })).toContain("do not match");
    expect(authErrorMessage({ message: "Email not confirmed" })).toContain("not confirmed yet");
    expect(authErrorMessage({ message: "x", code: "over_email_send_rate_limit" })).toContain("wait");
  });
  it("never shows a raw technical error", () => expect(authErrorMessage({ message: "AuthApiError: unexpected_failure" })).not.toContain("AuthApi"));
  it("recognises an unconfirmed email", () => expect(isUnconfirmedEmail({ message: "", code: "email_not_confirmed" })).toBe(true));
});
