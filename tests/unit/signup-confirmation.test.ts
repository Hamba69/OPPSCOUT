// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "@/components/auth-form";

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), signInWithPassword: vi.fn(), resend: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: mocks }) }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks }));

const check = vi.fn();
const answer = (problem: string | null) => ({ ok: true, json: async () => ({ data: { problem } }) });
beforeEach(() => { vi.resetAllMocks(); check.mockResolvedValue(answer(null)); vi.stubGlobal("fetch", check); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function signUp(password = "Strong-pass-1", email = "amina@company.co.ug"): void {
  render(createElement(AuthForm, { nextPath: "/feed", signupPath: "/profile", initialMode: "signup" }));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "2000-01-01" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.submit(screen.getByRole("button", { name: /^Create account/ }).closest("form")!);
}

describe("signing up with email confirmation on", () => {
  it("keeps the person out until they open the emailed link, and lets them resend it", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null, user: { identities: [{ id: "1" }] } }, error: null });
    mocks.resend.mockResolvedValue({ error: null });
    signUp();
    await screen.findByText(/We sent a link to amina@company.co.ug/);
    expect(mocks.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resend confirmation email" }));
    await screen.findByText(/Confirmation email resent/);
  });
  it("says when the email already has an account", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null, user: { identities: [] } }, error: null });
    signUp();
    await screen.findByText(/already an account with this email/);
  });
  it("refuses login before the email is confirmed, and offers a new link", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed", code: "email_not_confirmed" } });
    render(createElement(AuthForm, { nextPath: "/feed" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "amina@example.org" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Strong-pass-1" } });
    fireEvent.submit(screen.getByRole("button", { name: /^Log in/ }).closest("form")!);
    await screen.findByRole("button", { name: "Resend confirmation email" });
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("refuses a weak password", async () => {
    signUp("password");
    await screen.findByRole("status");
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});

describe("the email address at sign-up", () => {
  const create = (): void => { fireEvent.submit(screen.getByRole("button", { name: /^Create account/ }).closest("form")!); };
  it("makes no account when the server says the provider does not exist", async () => {
    check.mockResolvedValue(answer("We can't find “nosuch.co.ug”. Check the part after the @."));
    signUp(undefined, "amina@nosuch.co.ug");
    await screen.findByText(/We can't find “nosuch.co.ug”/);
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
  it("offers a correction for a slip, and uses it when tapped", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    signUp(undefined, "aminanakato@gmial.com");
    fireEvent.click(await screen.findByRole("button", { name: "aminanakato@gmail.com" }));
    expect(mocks.signUp).not.toHaveBeenCalled();
    create();
    await vi.waitFor(() => expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "aminanakato@gmail.com" })));
  });
  it("keeps the address as typed when they press Create account again", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    signUp(undefined, "aminanakato@gmai.com");
    await screen.findByText(/Did you mean/);
    create();
    await vi.waitFor(() => expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({ email: "aminanakato@gmai.com" })));
  });
  it("still lets people sign up when the check cannot run", async () => {
    check.mockRejectedValue(new Error("offline"));
    mocks.signUp.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    signUp();
    await vi.waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/profile"));
  });
});
