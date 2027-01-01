// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth-form";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { ResetPasswordForm } from "@/components/reset-password-form";

const mocks = vi.hoisted(() => ({
  verifyOtp: vi.fn(), updateUser: vi.fn(), getUser: vi.fn(),
  push: vi.fn(), replace: vi.fn(), refresh: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: mocks }) }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "test-user" } }, error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("password recovery", () => {
  it("starts in signup mode when requested", () => {
    render(createElement(AuthForm, { nextPath: "/feed", initialMode: "signup" }));
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Create account/ })).toBeTruthy();
    expect(screen.queryByText("Forgot password?")).toBeNull();
  });

  it("leads from login to the forgotten password page", () => {
    render(createElement(AuthForm, { nextPath: "/feed" }));
    expect(screen.getByText("Forgot password?").getAttribute("href")).toBe("/forgot-password");
  });

  it("asks for the email, then the code, then a new password", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", request);
    mocks.verifyOtp.mockResolvedValueOnce({ error: { message: "Token has expired or is invalid" } }).mockResolvedValue({ error: null });
    render(createElement(ForgotPasswordForm));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "Person@company.com" } });
    fireEvent.submit(screen.getByRole("button", { name: /Send me a code/ }).closest("form")!);
    const code = await screen.findByLabelText("Code from the email");
    expect(request.mock.calls[0]![0]).toBe("/api/v1/account/password-code");
    fireEvent.change(code, { target: { value: "123 456" } });
    fireEvent.submit(code.closest("form")!);
    await screen.findByText(/isn't right, or it has expired/);
    expect(mocks.push).not.toHaveBeenCalled();
    fireEvent.submit(code.closest("form")!);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/reset-password"));
    expect(mocks.verifyOtp).toHaveBeenLastCalledWith({ email: "person@company.com", token: "123456", type: "recovery" });
    vi.unstubAllGlobals();
  });

  it("says so when the email could not be sent, and stays on the first step", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: { message: "We can't send email right now." } }) }));
    render(createElement(ForgotPasswordForm));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "person@company.com" } });
    fireEvent.submit(screen.getByRole("button", { name: /Send me a code/ }).closest("form")!);
    await screen.findByText("We can't send email right now.");
    expect(screen.getByLabelText("Email")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("blocks password updates without a valid session and offers recovery", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    render(createElement(ResetPasswordForm, { returnTo: "/feed" }));
    await screen.findByText(/Your reset session has expired/);
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/forgot-password");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("shows success before redirecting to the feed", async () => {
    render(createElement(ResetPasswordForm, { returnTo: "/feed" }));
    await waitFor(() => expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false));
    vi.useFakeTimers();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "Test-password-123!" } });
    await fireEvent.submit(screen.getByRole("button").closest("form")!);
    // Flush React updates before advancing the redirect timer.
    const { act } = await import("@testing-library/react");
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("status").textContent).toContain("Password updated");
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "Test-password-123!" });
    expect(mocks.replace).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(mocks.replace).toHaveBeenCalledWith("/feed");
  });

  it("handles a session expiring during the password update", async () => {
    mocks.updateUser.mockResolvedValue({ error: { status: 401, message: "expired" } });
    render(createElement(ResetPasswordForm, { returnTo: "/feed" }));
    await waitFor(() => expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "Test-password-123!" } });
    fireEvent.submit(screen.getByRole("button").closest("form")!);
    await screen.findByText(/Your reset session has expired/);
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("rejects weak new passwords before updating the account", async () => {
    render(createElement(ResetPasswordForm, { returnTo: "/feed" }));
    await waitFor(() => expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short!" } });
    fireEvent.submit(screen.getByRole("button").closest("form")!);
    await screen.findByText("Use at least 8 characters.");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});

describe("password rules", () => {
  it("accepts 8 characters with mixed case, a number and a symbol", async () => {
    const { validateSignupPassword } = await import("@/lib/password");
    expect(validateSignupPassword("Abcde1!x")).toBeNull();
    expect(validateSignupPassword("Abcd1!x")).toBe("Use at least 8 characters.");
    expect(validateSignupPassword("abcdefg1!")).toMatch(/uppercase/);
  });
});
