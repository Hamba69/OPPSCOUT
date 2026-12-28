// @vitest-environment jsdom
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/feed";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { InstallPrompt } from "@/components/install-prompt";
import * as pushClient from "@/lib/push-client";

function setUserAgent(value: string): void {
  Object.defineProperty(window.navigator, "userAgent", { value, configurable: true });
}

beforeEach(() => {
  pathname = "/feed";
  window.localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  setUserAgent("Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile");
});

afterEach(() => cleanup());

describe("install prompt", () => {
  it("offers a one-tap install when the browser allows it, and remembers Not now", async () => {
    render(createElement(InstallPrompt));
    expect(screen.queryByRole("dialog")).toBeNull();
    const event = Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn().mockResolvedValue(undefined), userChoice: Promise.resolve({ outcome: "accepted" }) });
    await act(async () => { window.dispatchEvent(event); });
    expect(screen.getByText("Get the OppScout app")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem("oppscout.install-dismissed-at")).not.toBeNull();
  });

  it("shows iPhone users how to add OppScout to the home screen", () => {
    setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1");
    render(createElement(InstallPrompt));
    expect(screen.getByText(/Add to Home Screen/)).toBeTruthy();
  });

  it.each(["/login", "/admin", "/", "/profile", "/dashboard/new"])("stays out of the way on %s", (path) => {
    setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1");
    pathname = path;
    render(createElement(InstallPrompt));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says why notifications could not be turned on, then leaves by itself and does not come back", async () => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const support = vi.spyOn(pushClient, "pushSupport").mockReturnValue("supported");
    const enable = vi.spyOn(pushClient, "enablePush").mockResolvedValue("worker");
    vi.stubGlobal("Notification", { permission: "default" });
    const view = render(createElement(InstallPrompt));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Turn on notifications" })); });
    expect(screen.getByRole("status").textContent).toContain("could not start notifications");
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(8_000); });
    expect(screen.queryByRole("dialog")).toBeNull();
    view.unmount();
    render(createElement(InstallPrompt));
    expect(screen.queryByRole("dialog")).toBeNull();
    support.mockRestore(); enable.mockRestore(); vi.unstubAllGlobals(); vi.useRealTimers();
  });
});
