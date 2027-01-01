import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ store: new Map<string, string>(), sent: [] as Array<{ to: string; text: string; subject: string }>, fail: false, generateLink: vi.fn(), refreshSession: vi.fn() }));
vi.mock("@/config/email-confirmation", () => ({ EMAIL_CONFIRMATION_ON: true }));
vi.mock("@/lib/privacy-hash", () => ({ privacyHash: (value: string, purpose: string) => `${purpose}|${value}` }));
vi.mock("@/lib/supabase/proxy", () => ({ refreshSession: mocks.refreshSession }));
vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: () => ({ auth: { admin: { generateLink: mocks.generateLink } } }) }));
vi.mock("@/services/account/email-sender", () => ({
  requireEmailSender: async () => undefined,
  sendAccountEmail: async (message: { to: string; text: string; subject: string }) => { if (mocks.fail) throw new Error("refused"); mocks.sent.push(message); },
}));
vi.mock("@/lib/redis", () => ({
  redis: async (commands: Array<Array<string | number>>) => commands.map(([name, key, ...rest]) => {
    const id = String(key), store = mocks.store;
    if (name === "SET") { if (rest.includes("NX") && store.has(id)) return null; store.set(id, String(rest[0])); return "OK"; }
    if (name === "GET") return store.get(id) ?? null;
    if (name === "INCR") { const value = Number(store.get(id) ?? 0) + 1; store.set(id, String(value)); return value; }
    if (name === "DEL") return [id, ...rest.map(String)].filter((item) => store.delete(item)).length;
    return 1;
  }),
}));

import { hasConfirmedEmail } from "@/lib/confirmed-email";
import proxy from "@/proxy";
import { codeEmail, sendWithBrevo } from "@/services/account/brevo";
import { checkConfirmationCode, sendConfirmationCode, sendPasswordCode } from "@/services/account/email-codes";

const email = "amina@company.co.ug";
const lastCode = (): string => /^(\d+) is your/.exec(mocks.sent.at(-1)!.subject)![1]!;
const nextMinute = (): void => { for (const key of mocks.store.keys()) if (key.endsWith(":wait")) mocks.store.delete(key); };
const wrong = (code: string): string => code === "000000" ? "111111" : "000000";
beforeEach(() => { mocks.store.clear(); mocks.sent.length = 0; mocks.fail = false; vi.clearAllMocks(); });

describe("confirmation codes", () => {
  it("accepts the emailed code once, and keeps no readable copy of it", async () => {
    expect(await sendConfirmationCode(email)).toBe("sent");
    const code = lastCode();
    expect(code).toMatch(/^\d{6}$/);
    await checkConfirmationCode(email, code);
    await expect(checkConfirmationCode(email, code)).rejects.toThrow(/expired/);
  });
  it("does not accept a code sent to someone else", async () => {
    await sendConfirmationCode(email);
    await expect(checkConfirmationCode("other@company.co.ug", lastCode())).rejects.toThrow(/expired/);
  });
  it("stops guessing after five wrong codes, even if the next is right", async () => {
    await sendConfirmationCode(email);
    const code = lastCode();
    for (let i = 0; i < 5; i += 1) await expect(checkConfirmationCode(email, wrong(code))).rejects.toThrow(/isn't right/);
    await expect(checkConfirmationCode(email, code)).rejects.toThrow(/Too many/);
    await expect(checkConfirmationCode(email, code)).rejects.toThrow(/expired/);
  });
  it("sends at most one email a minute and six a day to an address", async () => {
    await sendConfirmationCode(email);
    expect(await sendConfirmationCode(email)).toBe("recent");
    for (let i = 0; i < 5; i += 1) { nextMinute(); await sendConfirmationCode(email); }
    nextMinute();
    await expect(sendConfirmationCode(email)).rejects.toThrow(/several codes today/);
    expect(mocks.sent).toHaveLength(6);
  });
  it("lets people ask again straight away when the email could not be sent", async () => {
    mocks.fail = true;
    await expect(sendConfirmationCode(email)).rejects.toThrow();
    mocks.fail = false;
    expect(await sendConfirmationCode(email)).toBe("sent");
  });
});

describe("password codes", () => {
  it("emails the code the sign-in service made", async () => {
    mocks.generateLink.mockResolvedValue({ data: { properties: { email_otp: "654321" } }, error: null });
    await sendPasswordCode(email);
    expect(mocks.sent[0]).toMatchObject({ to: email, subject: "654321 is your OppScout code" });
  });
  it("sends nothing, and says nothing, when there is no account", async () => {
    mocks.generateLink.mockResolvedValue({ data: {}, error: { code: "user_not_found", status: 404 } });
    await expect(sendPasswordCode(email)).resolves.toBeUndefined();
    expect(mocks.sent).toHaveLength(0);
  });
});

describe("who may use OppScout once confirmation is on", () => {
  const person = { id: "u", email: "Amina@Company.co.ug", user_metadata: { dateOfBirth: "2000-03-01" } };
  it("needs the confirmed address to be the one on the account", () => {
    expect(hasConfirmedEmail(person)).toBe(false);
    expect(hasConfirmedEmail({ ...person, app_metadata: { confirmedEmail: "old@company.co.ug" } })).toBe(false);
    expect(hasConfirmedEmail({ ...person, app_metadata: { confirmedEmail: email } })).toBe(true);
    expect(hasConfirmedEmail({ ...person, app_metadata: { role: "admin" } })).toBe(true);
  });
  it("does not trust a confirmation people could write on their own account", () => {
    expect(hasConfirmedEmail({ ...person, user_metadata: { confirmedEmail: email } } as never)).toBe(false);
  });
  it("sends unconfirmed people to the code page and back to where they were going", async () => {
    mocks.refreshSession.mockResolvedValue({ configured: true, user: person, response: NextResponse.next() });
    const location = new URL((await proxy(new NextRequest("http://localhost:3000/saved"))).headers.get("location")!);
    expect(location.pathname).toBe("/confirm-email");
    expect(location.searchParams.get("next")).toBe("/saved");
  });
});

describe("sending through Brevo", () => {
  const sender = { apiKey: "xkeysib-test", fromEmail: "sender@gmail.com", fromName: "OppScout" };
  it("passes the message on, and reports a refusal", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 201 })).mockResolvedValueOnce(new Response("sender not valid", { status: 400 }));
    const message = codeEmail(email, "123456", "confirm", 15);
    expect(await sendWithBrevo(sender, message, fetcher)).toBeNull();
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({ to: [{ email }], sender: { email: "sender@gmail.com" } });
    expect(await sendWithBrevo(sender, message, fetcher)).toContain("sender not valid");
  });
});
