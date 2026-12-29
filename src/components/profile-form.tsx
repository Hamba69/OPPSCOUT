"use client";

import { Icon } from "@/components/custom-icon";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { ProfileMultiChoice, ProfileSelect } from "@/components/profile-choice";
import { apiErrorMessage } from "@/lib/api-error-message";
import { dateOfBirthProblem } from "@/lib/date-of-birth";
import { calculateProfileCompleteness, getMissingCoreFields, getMissingForMatching, getMissingOptionalFields } from "@/services/profile/completeness";
import type { ProfileChoice, ProfileChoices } from "@/services/profile/choices";

export interface ExperienceItem { title: string; organization: string; months: number }

export interface ProfileFormInitial {
  /** The account's email, stored with a new profile. It is not asked for: people already signed up with it. */
  email: string;
  name: string; dateOfBirth: string; location: string;
  educationLevel: string; fieldOfStudy: string; graduationStatus: string;
  skills: string[]; certifications: string[]; languages: string[];
  workExperience: ExperienceItem[]; internshipExperience: ExperienceItem[];
  opportunityCategories: string[]; careerInterests: string[]; preferredLocations: string[];
  workModePreference: "remote" | "onsite" | "hybrid" | "";
}

type State = Omit<ProfileFormInitial, "email">;
type Errors = Partial<Record<"name" | "dateOfBirth" | "location", string>>;

const EDUCATION_ORDER = ["no formal education", "secondary", "certificate", "diploma", "bachelors", "masters", "phd"];
const GRADUATION: ProfileChoice[] = [
  { value: "studying", label: "Currently studying" }, { value: "first year", label: "First year" }, { value: "second year", label: "Second year" },
  { value: "third year", label: "Third year" }, { value: "final year", label: "Final year" }, { value: "masters student", label: "Master’s student" },
  { value: "phd student", label: "PhD student" }, { value: "graduated within 12 months", label: "Graduated within the last 12 months" }, { value: "graduated", label: "Graduated" },
];
const WORK_MODES = [["", "No preference"], ["onsite", "On-site"], ["hybrid", "Hybrid"], ["remote", "Remote"]] as const;

function Field({ label, required, plain, hint, error, children }: { label: string; required?: boolean; /** No "(optional)" beside the label. */ plain?: boolean; hint?: string; error?: string; children: React.ReactNode }): React.JSX.Element {
  return <label className="block"><span className="label">{label}{required && <span className="text-[#B3261E]" aria-hidden="true"> *</span>}{!required && !plain && <span className="ml-1 text-xs font-medium text-navy">(optional)</span>}</span>
    {children}
    {hint && !error && <span className="mt-1 block text-xs text-navy">{hint}</span>}
    {error && <span className="mt-1 block text-xs font-semibold text-[#B3261E]" role="alert">{error}</span>}
  </label>;
}

function Section({ id, title, hint, done, children }: { id: string; title: string; hint: string; done: boolean; children: React.ReactNode }): React.JSX.Element {
  return <section id={id} aria-labelledby={`${id}-title`} className="card scroll-mt-24">
    <div className="flex items-start justify-between gap-3">
      <div><h2 id={`${id}-title`} className="text-lg font-extrabold text-ink">{title}</h2><p className="mt-1 text-sm text-navy">{hint}</p></div>
      {done && <span className="badge-verified shrink-0">Complete</span>}
    </div>
    <div className="mt-5 space-y-5">{children}</div>
  </section>;
}

function TagInput({ label, hint, values, onChange, placeholder }: { label: string; hint: string; values: string[]; onChange: (v: string[]) => void; placeholder: string }): React.JSX.Element {
  const [draft, setDraft] = useState("");
  function add(): void {
    const value = draft.trim();
    if (value && !values.some((item) => item.toLowerCase() === value.toLowerCase()) && values.length < 50) onChange([...values, value]);
    setDraft("");
  }
  return <div><span className="label">{label} <span className="ml-1 text-xs font-medium text-navy">(optional)</span></span>
    <div className="flex gap-2"><input className="field" value={draft} maxLength={120} placeholder={placeholder} aria-label={label}
      onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} onBlur={add} />
      <button type="button" className="button-secondary button-tone tone-teal shrink-0" onClick={add} disabled={!draft.trim()}>Add</button></div>
    <p className="mt-1 text-xs text-navy">{hint}</p>
    {values.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{values.map((value) => <li key={value}><button type="button" onClick={() => onChange(values.filter((item) => item !== value))} aria-label={`Remove ${value}`}
      className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#FBE7A1] bg-[#FFF8DC] px-3 py-1 text-sm font-semibold text-ink hover:border-[#F5D76E]">{value}<Icon name="close" size={18} /></button></li>)}</ul>}
  </div>;
}

function ExperienceList({ title, addLabel, items, onChange }: { title: string; addLabel: string; items: ExperienceItem[]; onChange: (v: ExperienceItem[]) => void }): React.JSX.Element {
  function patch(index: number, change: Partial<ExperienceItem>): void { onChange(items.map((item, i) => (i === index ? { ...item, ...change } : item))); }
  return <div><div className="flex items-center justify-between gap-3"><h3 className="font-extrabold text-ink">{title}</h3>
    <button type="button" className="button-secondary button-tone tone-teal !min-h-10 !py-1.5 text-sm" disabled={items.length >= 30} onClick={() => onChange([...items, { title: "", organization: "", months: 0 }])}>{addLabel}</button></div>
    {items.length === 0 && <p className="mt-2 text-sm text-navy">Nothing added yet.</p>}
    <div className="mt-3 space-y-3">{items.map((item, index) => <fieldset key={index} className="rounded-2xl glass-inset p-4">
      <legend className="px-1 text-xs font-bold text-navy">{title} {index + 1}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Job title" required><input className="field" value={item.title} maxLength={160} onChange={(event) => patch(index, { title: event.target.value })} placeholder="e.g. Data Analyst" /></Field>
        <Field label="Organization"><input className="field" value={item.organization} maxLength={160} onChange={(event) => patch(index, { organization: event.target.value })} placeholder="e.g. Ministry of Health" /></Field>
        <Field label="Years" plain><select className="field" value={Math.floor(item.months / 12)} onChange={(event) => patch(index, { months: Number(event.target.value) * 12 + (item.months % 12) })}>{Array.from({ length: 31 }, (_, y) => <option key={y} value={y}>{y}</option>)}</select></Field>
        <Field label="Months" plain><select className="field" value={item.months % 12} onChange={(event) => patch(index, { months: Math.floor(item.months / 12) * 12 + Number(event.target.value) })}>{Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{m}</option>)}</select></Field>
      </div>
      <button type="button" className="mt-3 min-h-10 text-sm font-semibold text-[#B3261E] underline underline-offset-4" onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove this entry</button>
    </fieldset>)}</div></div>;
}

export function ProfileForm({ initial, choices, isNew, nextPath }: { initial: ProfileFormInitial; choices: ProfileChoices; isNew: boolean; nextPath: string }): React.JSX.Element {
  const router = useRouter();
  const [state, setState] = useState<State>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    if (status !== "error") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 10000);
    return () => window.clearTimeout(timeout);
  }, [status]);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const education = useMemo(() => [...choices.educationLevel].sort((a, b) => (EDUCATION_ORDER.indexOf(a.value) + 99) % 99 - (EDUCATION_ORDER.indexOf(b.value) + 99) % 99 || a.label.localeCompare(b.label)), [choices.educationLevel]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent): void => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set<K extends keyof State>(key: K, value: State[K]): void { setState((current) => ({ ...current, [key]: value })); setDirty(true); setStatus("idle"); }

  const done = {
    personal: Boolean(state.name.trim() && state.dateOfBirth && state.location),
    education: Boolean(state.educationLevel && state.fieldOfStudy && state.graduationStatus),
    skills: state.skills.length > 0 && state.languages.length > 0,
    experience: state.workExperience.length + state.internshipExperience.length > 0,
    preferences: state.opportunityCategories.length > 0 && state.preferredLocations.length > 0,
  };
  const completenessProfile = {
    ...state,
    dateOfBirth: state.dateOfBirth ? new Date(`${state.dateOfBirth}T00:00:00Z`) : null,
    workModePreference: state.workModePreference || null,
  };
  const completeness = calculateProfileCompleteness(completenessProfile);
  const incompleteFields = getMissingCoreFields(completenessProfile);
  const optionalFields = getMissingOptionalFields(completenessProfile);
  const neededForMatches = getMissingForMatching(completenessProfile);
  const remainingLabel = `${incompleteFields.length ? `Fields remaining: ${incompleteFields.join(", ")}.` : "All profile fields are complete."}${optionalFields.length ? ` Optional extras: ${optionalFields.join(", ")}.` : ""}`;

  // Sign-up already asked for it. It shows again when editing, or when there is something to correct.
  const askBirthDate = !isNew || Boolean(dateOfBirthProblem(initial.dateOfBirth));

  function validate(): Errors {
    const next: Errors = {};
    if (state.name.trim().length < 2) next.name = "Enter your full name.";
    const birthProblem = dateOfBirthProblem(state.dateOfBirth);
    if (birthProblem) next.dateOfBirth = birthProblem;
    if (!state.location) next.location = "Choose the district in Uganda where you live.";
    return next;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    setProblem("");
    if (Object.keys(found).length) { setStatus("error"); document.getElementById("personal")?.scrollIntoView?.({ behavior: "smooth" }); return; }
    setStatus("saving");
    const experience = (items: ExperienceItem[]): { title: string; organization?: string; months: number }[] => items.filter((item) => item.title.trim())
      .map((item) => ({ title: item.title.trim(), ...(item.organization.trim() ? { organization: item.organization.trim() } : {}), months: item.months }));
    // Phone, institution, links and projects are no longer asked for. They are left out here, so saving never wipes older answers.
    const body = {
      ...(isNew && initial.email ? { email: initial.email } : {}),
      name: state.name.trim(), dateOfBirth: state.dateOfBirth || null, location: state.location || null,
      educationLevel: state.educationLevel || null, fieldOfStudy: state.fieldOfStudy || null, graduationStatus: state.graduationStatus || null,
      skills: state.skills, certifications: state.certifications, languages: state.languages,
      workExperience: experience(state.workExperience), internshipExperience: experience(state.internshipExperience),
      opportunityCategories: state.opportunityCategories, careerInterests: state.careerInterests, preferredLocations: state.preferredLocations,
      workModePreference: state.workModePreference || null,
      // Sharing profiles with organisations is retired; saving turns off any earlier opt-in.
      shareWithOrganizations: false, shareContactDetails: false,
    };
    try {
      const response = await fetch("/api/v1/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) { setProblem(await apiErrorMessage(response, "")); setStatus("error"); return; }
      // Every successful save, first-time or edit, goes straight to the matches, refreshed for the new profile.
      setDirty(false); setStatus("saved");
      router.push(nextPath); router.refresh();
    } catch { setStatus("error"); }
  }

  return <div className="mt-6">
    <div className="mb-5 max-w-[14rem]">
      <div className="group relative w-fit">
        <p className="text-sm font-bold text-ink" tabIndex={0} aria-describedby="profile-completeness-details">{completeness}% complete</p>
        <div aria-hidden="true" role="tooltip" className="pointer-events-none absolute left-0 top-full z-20 hidden max-h-64 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-white/80 bg-white/90 p-3 backdrop-blur-xl text-xs text-navy shadow-soft group-hover:block group-focus-within:block">
          <strong className="text-ink">{incompleteFields.length ? "Fields remaining" : "Profile complete"}</strong>
          {incompleteFields.length > 0 && <ul className="mt-1 list-inside list-disc">{incompleteFields.map((field) => <li key={field}>{field}</li>)}</ul>}
          {optionalFields.length > 0 && <><strong className="mt-2 block text-ink">Optional extras</strong><p className="mt-0.5">Not counted in the percentage: {optionalFields.join(", ")}.</p></>}
        </div>
      </div>
      <p id="profile-completeness-details" className="sr-only">{remainingLabel}</p>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={completeness} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completeness"><div className="h-full rounded-full bg-gradient-to-r from-[#FFE27A] to-[#FFC700]" style={{ width: `${completeness}%` }} /></div>
    </div>

    <form onSubmit={submit} noValidate className="space-y-5 [&_input]:scroll-mb-28 [&_select]:scroll-mb-28 [&_textarea]:scroll-mb-28">
      <Section id="personal" title="Personal details" hint="Used to check age limits and find opportunities near you. Never shown to other users." done={done.personal}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Full name" required error={errors.name}><input className="field" value={state.name} autoComplete="name" maxLength={120} required aria-invalid={Boolean(errors.name)} onChange={(event) => set("name", event.target.value)} placeholder="e.g. Amina Nakato" /></Field>
          {askBirthDate && <Field label="Date of birth" required hint="Some opportunities have age limits." error={errors.dateOfBirth}><input className="field" type="date" value={state.dateOfBirth} max={today} required aria-invalid={Boolean(errors.dateOfBirth)} onChange={(event) => set("dateOfBirth", event.target.value)} /></Field>}
        </div>
        <div>
          <ProfileSelect name="location" label="Current location (district in Uganda)" options={choices.location} value={state.location} onChange={(v) => set("location", v)} />
          {errors.location && <span className="mt-1 block text-xs font-semibold text-[#B3261E]" role="alert">{errors.location}</span>}
        </div>
      </Section>

      <Section id="education" title="Education" hint="Eligibility is checked against these details first." done={done.education}>
        <div className="grid gap-4 md:grid-cols-2">
          <ProfileSelect name="educationLevel" label="Highest education level" options={education} value={state.educationLevel} onChange={(v) => set("educationLevel", v)} />
          <ProfileSelect name="graduationStatus" label="Study status" options={GRADUATION} value={state.graduationStatus} onChange={(v) => set("graduationStatus", v)} />
          <ProfileSelect name="fieldOfStudy" label="Field of study" options={choices.fieldOfStudy} value={state.fieldOfStudy} onChange={(v) => set("fieldOfStudy", v)} allowCustom />
        </div>
      </Section>

      <Section id="skills" title="Skills and languages" hint="The more you list, the better your matches." done={done.skills}>
        <ProfileMultiChoice name="skills" label="Skills" options={choices.skills} values={state.skills} onChange={(v) => set("skills", v)} />
        <TagInput label="Certifications" hint="For example: CPA, PMP, AWS Cloud Practitioner. Type one and press Add." values={state.certifications} onChange={(v) => set("certifications", v)} placeholder="Certification name" />
        <ProfileMultiChoice name="languages" label="Languages" hint="The ones you can work in." options={choices.languages} values={state.languages} onChange={(v) => set("languages", v)} />
      </Section>

      <Section id="experience" title="Experience" hint="Add roles you have held. Duration is used for experience requirements." done={done.experience}>
        <ExperienceList title="Work experience" addLabel="Add role" items={state.workExperience} onChange={(v) => set("workExperience", v)} />
        <ExperienceList title="Internships" addLabel="Add internship" items={state.internshipExperience} onChange={(v) => set("internshipExperience", v)} />
      </Section>

      <Section id="preferences" title="Opportunity preferences" hint="Tell us what you are looking for so we can rank it first." done={done.preferences}>
        <ProfileMultiChoice name="opportunityCategories" label="Opportunity types" options={choices.opportunityCategories} values={state.opportunityCategories} onChange={(v) => set("opportunityCategories", v)} allowCustom={false} showAll />
        <ProfileMultiChoice name="careerInterests" label="Career interests" hint="Sectors or areas you want to work in." options={choices.careerInterests} values={state.careerInterests} onChange={(v) => set("careerInterests", v)} allowCustom={false} showAll />
        <ProfileMultiChoice name="preferredLocations" label="Preferred locations" hint="Where you would be willing to work or study." options={choices.preferredLocations} values={state.preferredLocations} onChange={(v) => set("preferredLocations", v)} allowCustom={false} />
        <Field label="Work arrangement"><select className="field" value={state.workModePreference} onChange={(event) => set("workModePreference", event.target.value as State["workModePreference"])}>{WORK_MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      </Section>

      {/* Sits at the bottom edge (there is no bottom navigation), and fields keep clear of it when focused. */}
      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+var(--phone-bar,0rem)+0.75rem)] z-10 flex flex-wrap items-center gap-3 rounded-3xl glass-strong p-3 shadow-soft md:bottom-4">
        <button className="button" disabled={status === "saving" || status === "saved"}>{status === "saving" || status === "saved" ? "Saving…" : isNew ? "Save and see my matches" : "Save changes"}</button>
        <p className="min-w-0 flex-1 basis-full text-sm empty:hidden sm:basis-0" role="status" aria-live="polite">
          {status === "error" && <span className="font-medium text-[#6B4E00]">{Object.keys(errors).length ? "Please correct the highlighted fields under Personal details." : `We could not save your profile. ${problem || "Please try again."}`}</span>}
          {status === "idle" && neededForMatches.length > 0 && <span className="text-navy">Needed for matches: {neededForMatches[0].toLowerCase()}{neededForMatches.length > 1 && ` and ${neededForMatches.length - 1} more`}</span>}
          {status === "idle" && !neededForMatches.length && dirty && <span className="text-navy">You have unsaved changes.</span>}
        </p>
      </div>
    </form>
  </div>;
}
