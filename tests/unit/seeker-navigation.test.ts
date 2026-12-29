// @vitest-environment jsdom
import { createElement, type ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/feed" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => {
    void prefetch;
    return createElement("a", { ...props, href }, children);
  },
}));

import { SeekerFrame } from "@/components/app-shell";

afterEach(cleanup);

describe("seeker navigation", () => {
  it("keeps every option on show, with nothing to open first", () => {
    render(createElement(SeekerFrame, null, createElement("main", null, "Matches page")));

    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    for (const [name, href] of [["Matches", "/feed"], ["Saved", "/saved"], ["Opportunities", "/opportunities"], ["My profile", "/profile"], ["Feedback", "/feedback"]]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
    }
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Matches" }).getAttribute("aria-current")).toBe("page");
  });

  it("uses a short label under the icon where the full name would not fit on a phone", () => {
    render(createElement(SeekerFrame, null, createElement("main")));
    expect(screen.getByText("Opportunities").dataset.short).toBe("Browse");
    expect(screen.getByText("Saved").dataset.short).toBe("Saved");
  });
});
