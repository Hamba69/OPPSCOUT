import { describe, expect, it, vi } from "vitest";

import { EMAIL_MESSAGES, emailProblem, emailSuggestion } from "@/lib/email-check";
import { emailDomainProblem } from "@/services/account/email-domain";

vi.mock("server-only", () => ({}));
const fail = (code: string) => async (): Promise<never> => { throw Object.assign(new Error(code), { code }); };
const dns = (over: object) => ({ resolveMx: fail("ENODATA"), resolve4: fail("ENODATA"), resolve6: fail("ENODATA"), ...over }) as never;

describe("email address checks", () => {
  it("accepts ordinary addresses", () => {
    for (const email of ["amina.nakato@gmail.com", " Grace+jobs@Gmail.com".replace("Grace", "gracejobs"), "hr@mak.ac.ug", "o'neil@company.co.uk", "a@bukedde.co.ug", "info@xn--bcher-kva.example-shop.com"]) expect(emailProblem(email), email).toBeNull();
  });
  it("refuses incomplete or impossible addresses", () => {
    for (const email of ["", "amina", "amina@", "@gmail.com", "aaa@bbb", "a..b@company.com", ".a@company.com", "a b@company.com", "a@-company.com", "a@company.c", "a@1.2.3.4"]) expect(emailProblem(email), email).toBe(EMAIL_MESSAGES.format);
    expect(emailProblem("abc@gmail.com")).toBe(EMAIL_MESSAGES.gmail);
    expect(emailProblem("amina_n12@gmail.com")).toBe(EMAIL_MESSAGES.gmail);
  });
  it("refuses stand-in and throwaway addresses", () => {
    expect(emailProblem("test@example.com")).toBe(EMAIL_MESSAGES.placeholder);
    expect(emailProblem("someone@mailinator.com")).toBe(EMAIL_MESSAGES.disposable);
    expect(emailProblem("someone@team.yopmail.com")).toBe(EMAIL_MESSAGES.disposable);
  });
  it("suggests the provider a slip was meant for, and leaves real ones alone", () => {
    for (const domain of ["gmial.com", "gmai.com", "gmaill.com", "gnail.com", "gmail.con", "gmail.co"]) expect(emailSuggestion(`Amina.N@${domain}`), domain).toBe("Amina.N@gmail.com");
    expect(emailSuggestion("a@yaho.com")).toBe("a@yahoo.com");
    expect(emailSuggestion("a@hotmial.com")).toBe("a@hotmail.com");
    for (const domain of ["gmail.com", "ymail.com", "mail.com", "yahoo.co.uk", "mak.ac.ug", "kyu.ac.ug"]) expect(emailSuggestion(`a@${domain}`), domain).toBeNull();
  });
});

describe("whether the provider takes email", () => {
  it("passes a domain with mail servers, or with an address of its own", async () => {
    expect(await emailDomainProblem("mak.ac.ug", dns({ resolveMx: async () => [{ exchange: "aspmx.l.google.com", priority: 1 }] }))).toBeNull();
    expect(await emailDomainProblem("small.co.ug", dns({ resolve4: async () => ["1.2.3.4"] }))).toBeNull();
  });
  it("refuses a domain that does not exist, takes no email or is a throwaway in disguise", async () => {
    expect(await emailDomainProblem("nosuch.co.ug", dns({ resolveMx: fail("ENOTFOUND") }))).toBe(EMAIL_MESSAGES.noDomain("nosuch.co.ug"));
    expect(await emailDomainProblem("empty.com", dns({}))).toBe(EMAIL_MESSAGES.noMail("empty.com"));
    expect(await emailDomainProblem("nomail.com", dns({ resolveMx: async () => [{ exchange: "", priority: 0 }] }))).toBe(EMAIL_MESSAGES.noMail("nomail.com"));
    expect(await emailDomainProblem("disguise.com", dns({ resolveMx: async () => [{ exchange: "mail.mailinator.com", priority: 1 }] }))).toBe(EMAIL_MESSAGES.disposable);
  });
  it("lets the person through when the lookup itself fails or hangs", async () => {
    expect(await emailDomainProblem("mak.ac.ug", dns({ resolveMx: fail("ESERVFAIL") }))).toBeNull();
    expect(await emailDomainProblem("mak.ac.ug", dns({ resolve4: fail("ETIMEOUT") }))).toBeNull();
    vi.useFakeTimers();
    const pending = emailDomainProblem("mak.ac.ug", dns({ resolveMx: () => new Promise(() => undefined) }));
    await vi.advanceTimersByTimeAsync(3_100);
    expect(await pending).toBeNull();
    vi.useRealTimers();
  });
});
