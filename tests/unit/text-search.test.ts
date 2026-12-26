import { describe, expect, it } from "vitest";

import { matchesSearch } from "@/lib/text-search";

describe("in-browser search", () => {
  it("does not match part of an unrelated word in the details", () => {
    expect(matchesSearch("nurse", "Uganda Agroforestry Lead One Acre Fund Jinja", "manage each tree nursery")).toBe(false);
    expect(matchesSearch("nurse", "Enrolled Nurse Rwampara")).toBe(true);
  });
  it("finds results while a title is still being typed", () => {
    expect(matchesSearch("accou", "Senior Accountant")).toBe(true);
  });
  it("needs every word, in any order, and accepts plurals", () => {
    expect(matchesSearch("kampala accountants", "Accountant Kampala")).toBe(true);
    expect(matchesSearch("accountant gulu", "Accountant Kampala")).toBe(false);
    expect(matchesSearch("excel", "Office Typist", "skills: Excel, filing")).toBe(true);
  });
  it("shows everything for an empty search", () => expect(matchesSearch("  ", "Anything")).toBe(true));
});
