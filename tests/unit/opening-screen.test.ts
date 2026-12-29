// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ pathname: "/feed" }));
vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
import { NavigationTracker } from "@/components/back-button";

afterEach(cleanup);

it("treats the app as opening until someone moves to another page", () => {
  const view = render(createElement(NavigationTracker));
  view.rerender(createElement(NavigationTracker));
  expect(document.documentElement.hasAttribute("data-opened")).toBe(false);
  mocks.pathname = "/saved";
  view.rerender(createElement(NavigationTracker));
  expect(document.documentElement.hasAttribute("data-opened")).toBe(true);
});
