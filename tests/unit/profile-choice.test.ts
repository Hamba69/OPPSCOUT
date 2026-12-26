// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProfileMultiChoice } from "@/components/profile-choice";

afterEach(cleanup);

describe("profile choices", () => {
  it("shows a short list straight away, with no typing needed", () => {
    const onChange = vi.fn();
    render(createElement(ProfileMultiChoice, { name: "types", label: "Opportunity types", hint: "", options: [{ value: "job", label: "Jobs" }, { value: "grant", label: "Grants" }], values: ["grant"], onChange, allowCustom: false, showAll: true }));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Grants" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Jobs" }));
    expect(onChange).toHaveBeenCalledWith(["grant", "job"]);
  });
});
