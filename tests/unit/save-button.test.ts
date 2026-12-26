// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { SaveButton } from "@/components/save-button";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("shows an existing save, removes it, and remembers that when the card is redrawn", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal("fetch", fetchMock);
  render(createElement(SaveButton, { opportunityId: "o1", savedId: "s1" }));
  fireEvent.click(screen.getByRole("button", { name: "Saved. Tap to remove" }));
  await screen.findByRole("button", { name: "Save opportunity" });
  expect(fetchMock).toHaveBeenCalledWith("/api/v1/saved/s1", { method: "DELETE" });
  cleanup();
  render(createElement(SaveButton, { opportunityId: "o1", savedId: "s1" }));
  expect(screen.getByRole("button", { name: "Save opportunity" })).toBeTruthy();
});
