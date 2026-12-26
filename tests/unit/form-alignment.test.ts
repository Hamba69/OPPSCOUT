import { describe, expect, it } from "vitest";

import { endOfDayInUganda, formatDate } from "@/lib/dates";
import { profileSchema } from "@/lib/validation";
import { githubAddress, withHttps } from "@/lib/web-address";

describe("what people type matches what the server accepts", () => {
  it("accepts web addresses without https", () => {
    const typed = { githubUrl: githubAddress("www.github.com/amina"), portfolioUrl: withHttps("amina.dev") };
    expect(profileSchema.parse(typed)).toMatchObject({ githubUrl: "https://github.com/amina", portfolioUrl: "https://amina.dev" });
    expect(githubAddress("@amina")).toBe("https://github.com/amina");
    expect(withHttps("http://example.org")).toBe("https://example.org");
    expect(withHttps("  ")).toBe("");
  });
  it("does not turn an unsafe address into a safe-looking one", () => expect(withHttps("javascript:alert(1)")).toBe("javascript:alert(1)"));
  it("keeps a listing open until the end of its closing date in Uganda", () => {
    const closing = endOfDayInUganda("2027-01-10");
    expect(closing).toBe("2027-01-10T20:59:59.000Z");
    expect(formatDate(closing, { day: "numeric", month: "short" })).toContain("10");
  });
});
