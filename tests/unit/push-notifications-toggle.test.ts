// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PushNotificationsToggle } from "@/components/push-notifications-toggle";
import * as push from "@/lib/push-client";

beforeEach(() => {
  vi.stubGlobal("Notification", { permission: "default" });
  vi.spyOn(push, "pushSupport").mockReturnValue("supported");
  vi.spyOn(push, "deviceIsOn").mockResolvedValue(false);
  vi.spyOn(push, "disablePush").mockResolvedValue();
  vi.spyOn(push, "sendTestPush").mockResolvedValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const control = () => screen.getByRole("switch", { name: "Phone notifications" }) as HTMLButtonElement;

describe("the notifications switch in Settings", () => {
  it("is the only control, and turns notifications on and off", async () => {
    vi.spyOn(push, "enablePush").mockResolvedValue("on");
    render(createElement(PushNotificationsToggle));
    await waitFor(() => expect(control().disabled).toBe(false));
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByRole("button")).toBeNull();
    fireEvent.click(control());
    await waitFor(() => expect(control().getAttribute("aria-checked")).toBe("true"));
    expect(push.sendTestPush).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(control().disabled).toBe(false));
    fireEvent.click(control());
    await waitFor(() => expect(control().getAttribute("aria-checked")).toBe("false"));
    expect(push.disablePush).toHaveBeenCalledTimes(1);
  });
  it("stays off and says why when it could not be turned on", async () => {
    vi.spyOn(push, "enablePush").mockResolvedValue("profile-needed");
    render(createElement(PushNotificationsToggle));
    await waitFor(() => expect(control().disabled).toBe(false));
    fireEvent.click(control());
    expect((await screen.findByRole("status")).textContent).toContain("save your profile first");
    expect(control().getAttribute("aria-checked")).toBe("false");
  });
});
