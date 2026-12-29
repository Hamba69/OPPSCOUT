// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/feed" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
import { SeekerFrame } from "@/components/app-shell";
import { menuChanged } from "@/components/menu-badge";
import { getDemoCatalog } from "@/data/demo-catalog";
import { closingThisWeek, needsChanges } from "@/services/profile/menu-counts";

const fetchMock = vi.fn();
const reply = (count: number) => ({ ok: true, json: async () => ({ data: { count } }) });
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => { mocks.pathname = "/feed"; cleanup(); vi.unstubAllGlobals(); });

describe("numbers in the menu", () => {
  it("shows and explains saved opportunities closing soon, and updates after a change", async () => {
    fetchMock.mockResolvedValueOnce(reply(3)).mockResolvedValueOnce(reply(0));
    render(createElement(SeekerFrame, null, createElement("main")));
    expect(await screen.findByRole("link", { name: "Saved, 3 closing this week" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/menu?side=seeker", expect.anything());
    act(() => menuChanged());
    await waitFor(() => expect(screen.getByRole("link", { name: "Saved" })).toBeTruthy());
  });
  it("keeps the number when someone changes page before it arrives", async () => {
    let answer: (value: unknown) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const view = render(createElement(SeekerFrame, null, createElement("main")));
    mocks.pathname = "/profile";
    view.rerender(createElement(SeekerFrame, null, createElement("main")));
    await act(async () => { answer(reply(2)); });
    expect(await screen.findByRole("link", { name: "Saved, 2 closing this week" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("stays quiet when the number cannot be read", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(createElement(SeekerFrame, null, createElement("main")));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("link", { name: "Saved" })).toBeTruthy();
  });
  it("highlights the current page", async () => {
    fetchMock.mockResolvedValue(reply(0));
    const { container } = render(createElement(SeekerFrame, null, createElement("main")));
    expect(container.querySelector("aside")!.hasAttribute("data-glow")).toBe(true);
    await act(async () => { await Promise.resolve(); });
  });
  it("counts only open listings closing within a week, and posts sent back", () => {
    const now = new Date("2027-01-10T09:00:00Z");
    const base = getDemoCatalog().opportunities.find((item) => item.verificationStatus === "verified")!;
    const closing = (days: number | null) => ({ ...base, status: "open" as const, checkedAt: now, deadline: days === null ? null : new Date(now.getTime() + days * 86_400_000) });
    expect(closingThisWeek([closing(2), closing(7), closing(8), closing(-1), closing(null)], now)).toBe(2);
    expect(needsChanges([{ ...base, verificationStatus: "flagged" }, base])).toBe(1);
  });
});
