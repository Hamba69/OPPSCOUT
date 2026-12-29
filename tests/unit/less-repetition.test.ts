// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));

import { FeedbackForm } from "@/components/feedback-form";
import { workModeLabel } from "@/components/opportunity-facts";
import { ProfileForm, type ProfileFormInitial } from "@/components/profile-form";
import { PublisherOpportunityTable } from "@/components/publisher-opportunity-table";
import { SavedList, type SavedListItem } from "@/components/saved-list";
import { getDemoCatalog } from "@/data/demo-catalog";
import { buildProfileChoices } from "@/services/profile/choices";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const listings = getDemoCatalog().opportunities.slice(0, 3).map((item) => ({ ...item, status: "open" as const, deadline: null, verificationStatus: "verified" as const }));
const saved = (count: number): SavedListItem[] => Array.from({ length: count }, (_, i) => ({ id: `s${i}`, opportunityId: `o${i}`, status: i === 0 ? "applied" : "saved", category: "Jobs", organization: "Org", title: `Role ${i}`, deadlineLabel: "Open until filled", urgent: false }));

describe("controls appear only when they do something", () => {
  it("offers only the posting statuses in use, and none when there is one", () => {
    const view = render(createElement(PublisherOpportunityTable, { opportunities: listings }));
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Edit" })).toHaveLength(3);
    view.rerender(createElement(PublisherOpportunityTable, { opportunities: [{ ...listings[0]!, verificationStatus: "flagged" as const }, ...listings.slice(1)] }));
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["All", "Published", "Changes requested"]);
    expect(screen.getByText(/save it to send it back for review/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Changes requested" }));
    expect(screen.getAllByRole("link", { name: "Edit" })).toHaveLength(1);
  });
  it("keeps a short shortlist free of search and filters", () => {
    render(createElement(SavedList, { items: saved(2) }));
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
    cleanup();
    render(createElement(SavedList, { items: saved(6) }));
    expect(screen.getByRole("searchbox")).toBeTruthy();
    // Each card keeps its tick, but there is no filter for it.
    expect(screen.queryByRole("group")).toBeNull();
    expect((screen.getByRole("checkbox", { name: "Applied to Role 0" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByText("Mark as applied")).toHaveLength(5);
  });
  it("does not repeat a work arrangement the location already gives", () => {
    expect(workModeLabel({ workMode: "remote", location: "Remote" })).toBeNull();
    expect(workModeLabel({ workMode: "hybrid", location: "Kampala" })).toBe("Hybrid");
  });
});

describe("nothing is asked twice", () => {
  it("uses the account's email when someone signed in agrees to be contacted", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(FeedbackForm, { initialState: "ready", accountEmail: "nadia@example.com" }));
    fireEvent.click(screen.getByText("5"));
    fireEvent.click(screen.getByLabelText("You may contact me about this"));
    expect(screen.queryByLabelText(/Email address/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Your feedback"), { target: { value: "Please add more opportunities." } });
    fireEvent.click(screen.getByRole("button", { name: "Share feedback" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toMatchObject({ contact: true, contactEmail: "nadia@example.com" });
  });
  it("asks for the date of birth on a first profile only when sign-up did not record a usable one", () => {
    const initial: ProfileFormInitial = { certifications: [], workExperience: [], internshipExperience: [], name: "", email: "", educationLevel: "", fieldOfStudy: "", graduationStatus: "", dateOfBirth: "2001-05-14", location: "", skills: [], careerInterests: [], preferredLocations: [], opportunityCategories: [], languages: [], workModePreference: "" };
    const form = (isNew: boolean, dateOfBirth: string) => render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew, nextPath: "/feed", initial: { ...initial, dateOfBirth } }));
    form(true, "2001-05-14"); expect(screen.queryByLabelText(/Date of birth/)).toBeNull(); cleanup();
    form(true, ""); expect(screen.getByLabelText(/Date of birth/)).toBeTruthy(); cleanup();
    form(false, "2001-05-14"); expect(screen.getByLabelText(/Date of birth/)).toBeTruthy();
  });
});
