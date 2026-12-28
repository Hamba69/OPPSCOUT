// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileForm, type ProfileFormInitial } from "@/components/profile-form";
import { profileSchema } from "@/lib/validation";
import { buildProfileChoices } from "@/services/profile/choices";
import { getDemoCatalog } from "@/data/demo-catalog";
import { DEMO_USER_ID, MemoryRepository } from "@/lib/repository/memory";
import { buildRankedFeed } from "@/services/matching/feed";
import { OrbitMatchEngine } from "@/services/matching/orbit/engine";

const mocks = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), fetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => mocks }));
const initial: ProfileFormInitial = { certifications: [], workExperience: [], internshipExperience: [], name: "Nadia Kato", email: "", educationLevel: "", fieldOfStudy: "", graduationStatus: "", dateOfBirth: "2001-05-14", location: "Kampala", skills: [], careerInterests: [], preferredLocations: [], opportunityCategories: [], languages: [], workModePreference: "" };
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", mocks.fetch); mocks.fetch.mockResolvedValue({ ok: true }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("selectable matching profile", () => {
  it("shows a live completion percentage with remaining field names on hover", () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial }));

    const progress = screen.getByRole("progressbar", { name: "Profile completeness" });
    expect(Number(progress.getAttribute("aria-valuenow"))).toBeLessThan(100);
    expect(document.getElementById("profile-completeness-details")?.textContent).toContain("Fields remaining:");
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain("Work arrangement");
    expect(screen.queryByRole("navigation", { name: "Profile sections" })).toBeNull();
  });

  it("only shows checkbox choices after searching and lets users add a custom value", () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial }));

    const skills = within(screen.getByRole("group", { name: "Skills" }));
    expect(skills.queryByRole("checkbox")).toBeNull();
    fireEvent.change(skills.getByLabelText("Search skills"), { target: { value: "javascript" } });
    expect(skills.getByRole("checkbox", { name: "JavaScript" })).toBeTruthy();
    expect(skills.queryByRole("button", { name: /Show all/ })).toBeNull();
    fireEvent.change(skills.getByLabelText("Search skills"), { target: { value: "community mapping" } });
    fireEvent.click(skills.getByRole("button", { name: "Add “community mapping”" }));
    expect(skills.getByRole("button", { name: "Remove Community Mapping" })).toBeTruthy();
  });

  it("saves experience and certifications while preserving organization details", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial: { ...initial, certifications: ["CPA (U)"], workExperience: [{ title: "Analyst", organization: "Prior employer", months: 48 }] } }));
    fireEvent.change(within(screen.getByRole("group", { name: "Work experience 1" })).getByLabelText(/^Years/), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Add internship" }));
    fireEvent.change(within(screen.getByRole("group", { name: "Internships 1" })).getByLabelText(/Job title/), { target: { value: "Research intern" } });
    fireEvent.change(within(screen.getByRole("group", { name: "Internships 1" })).getByLabelText(/^Months/), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    const body = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    expect(body.workExperience).toEqual([{ title: "Analyst", organization: "Prior employer", months: 60 }]);
    expect(body.internshipExperience).toEqual([{ title: "Research intern", months: 6 }]);
    expect(body.certifications).toEqual(["CPA (U)"]);
    expect(profileSchema.safeParse(body).success).toBe(true);
  });
  it("sends exact scalar and array values, retaining selected skills after searching", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial }));
    fireEvent.change(screen.getByLabelText("Highest education level"), { target: { value: "bachelors" } });
    fireEvent.change(screen.getByLabelText("Field of study"), { target: { value: "computer science" } });
    fireEvent.change(screen.getByLabelText("Study status"), { target: { value: "graduated" } });
    fireEvent.change(screen.getByLabelText(/^Current location/), { target: { value: "Gulu" } });
    fireEvent.change(screen.getByLabelText("Search skills"), { target: { value: "javascript" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "JavaScript" }));
    fireEvent.change(screen.getByLabelText("Search skills"), { target: { value: "sql" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "SQL" }));
    fireEvent.change(screen.getByLabelText("Search languages"), { target: { value: "english" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "English" }));
    fireEvent.click(screen.getByRole("button", { name: "Jobs" }));
    fireEvent.change(screen.getByLabelText(/^Work arrangement/), { target: { value: "hybrid" } });
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    const [path, request] = mocks.fetch.mock.calls[0];
    expect(path).toBe("/api/v1/profile");
    const body = JSON.parse(request.body);
    expect(body).toMatchObject({ educationLevel: "bachelors", fieldOfStudy: "computer science", graduationStatus: "graduated", location: "Gulu", skills: ["javascript", "sql"], languages: ["English"], opportunityCategories: ["job"], workModePreference: "hybrid" });
    expect(body.careerInterests).toEqual([]);
    const repo = new MemoryRepository();
    const saved = await repo.updateProfile(DEMO_USER_ID, profileSchema.parse(body));
    expect(saved.skills).toEqual(["javascript", "sql"]);
    const matches = await buildRankedFeed(repo, DEMO_USER_ID, new Date(), new OrbitMatchEngine());
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((match) => match.score >= 0 && match.score <= 100)).toBe(true);
  });

  it("preserves existing custom values and allows removing a selected entry", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial: { ...initial, educationLevel: "legacy qualification", skills: ["rare craft", "research"], languages: ["Custom language"], preferredLocations: ["Kampala"] } }));
    expect((screen.getByLabelText("Highest education level") as HTMLSelectElement).value).toBe("legacy qualification");
    fireEvent.click(screen.getByRole("button", { name: "Remove Research" }));
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).toMatchObject({ educationLevel: "legacy qualification", location: "Kampala", skills: ["rare craft"], languages: ["Custom language"], preferredLocations: ["Kampala"] });
  });

  it("goes straight to the matches after saving changes, with no saved message", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial }));
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/feed"));
    expect(mocks.refresh).toHaveBeenCalled();
    expect(screen.queryByText(/Profile saved/)).toBeNull();
    expect(screen.queryByText(/View my matches/)).toBeNull();
  });

  it("keeps choices on a failed save and displays a save error", async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { details: { fieldErrors: { skills: ["Please review your skill entries."] } } } }) });
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial: { ...initial, skills: ["javascript"] } }));
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("We could not save your profile."));
    expect(screen.getByRole("button", { name: "Remove JavaScript" })).toBeTruthy();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("only offers Ugandan districts for location, with no free-text option", () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial }));
    const select = screen.getByLabelText(/^Current location/) as HTMLSelectElement;
    const values = [...select.options].map((option) => option.value);
    expect(values).toContain("Gulu");
    expect(values).not.toContain("__custom");
    expect(values).not.toContain("Remote");
    const preferred = within(screen.getByRole("group", { name: "Preferred locations" }));
    fireEvent.change(preferred.getByLabelText("Search preferred locations"), { target: { value: "Nairobi" } });
    expect(preferred.queryByRole("button", { name: /Add/ })).toBeNull();
  });

  it("requires a date of birth and a district before saving", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial: { ...initial, dateOfBirth: "", location: "" } }));
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(screen.getAllByRole("alert").map((item) => item.textContent).join(" ")).toMatch(/Enter your date of birth/));
    expect(screen.getAllByRole("alert").map((item) => item.textContent).join(" ")).toMatch(/district in Uganda/);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("asks only for what matching uses, and saving leaves older answers alone", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: false, nextPath: "/feed", initial: { ...initial, email: "nadia@example.com" } }));
    for (const label of [/Email address/, /Phone number/, /Institution/, /GitHub/, /Portfolio/]) expect(screen.queryByLabelText(label)).toBeNull();
    expect(screen.queryByText("Links and projects")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Save changes/ }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    const body = JSON.parse(mocks.fetch.mock.calls[0][1].body);
    for (const key of ["email", "phone", "institution", "githubUrl", "portfolioUrl", "otherLinks", "projects"]) expect(body).not.toHaveProperty(key);
  });

  it("stores the account's email with a new profile", async () => {
    render(createElement(ProfileForm, { choices: buildProfileChoices(getDemoCatalog().opportunities), isNew: true, nextPath: "/feed", initial: { ...initial, email: "nadia@example.com" } }));
    fireEvent.click(screen.getByRole("button", { name: /Save and see my matches/ }));
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled());
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body).email).toBe("nadia@example.com");
  });
});
