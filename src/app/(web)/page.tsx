import Link from "next/link";
import { redirect } from "next/navigation";

import { getOptionalAuth, getPageHomePath } from "@/lib/auth";

import { AdminPortalTrigger } from "@/components/admin-portal-trigger";
import { LandingExperience } from "@/components/landing-experience";

export const dynamic = "force-dynamic";

const SIGNUP = "/login?mode=signup&side=seeker";

/** Thin line icons for the "Why OppScout" grid, drawn in the brand's deep amber. */
const featureIcons = {
  match: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /></>,
  shield: <><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  clock: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9 2h6" /></>,
  grid: <><rect x="3" y="4" width="7" height="7" rx="1.5" /><rect x="14" y="4" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  pin: <><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  chart: <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
} as const;

const features: { icon: keyof typeof featureIcons; title: string; text: string }[] = [
  { icon: "match", title: "Matched to you", text: "Only opportunities you qualify for, ranked by how well they fit your studies and skills." },
  { icon: "shield", title: "Reviewed by our team", text: "Every listing is checked before you see it, so you can trust what you apply for." },
  { icon: "clock", title: "Deadlines in view", text: "Save what you like and see at a glance what closes first." },
  { icon: "grid", title: "Every kind in one place", text: "Jobs, scholarships, internships, grants, fellowships and training together." },
  { icon: "pin", title: "Built for Uganda", text: "Opportunities across the country, plus international ones Ugandans can apply for." },
  { icon: "chart", title: "Strengthen your profile", text: "Simple tips show what to add next to open up more matches." },
];

const promises = [
  ["Easy to post", "Share jobs, scholarships, grants and training in a few simple steps."],
  ["Reviewed before it goes live", "Our team checks every listing, so seekers trust what they see."],
  ["Reach all of Uganda", "Get your opportunity to qualified people far beyond Kampala."],
] as const;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ unlock?: string }> }): Promise<React.JSX.Element> {
  const unlock = (await searchParams).unlock === "1";
  const auth = await getOptionalAuth();
  if (auth && !unlock) redirect(await getPageHomePath());
  return (
    <main className="mx-auto flex w-full max-w-[74rem] flex-col px-4 pb-10 sm:px-6">
      <section className="landing-hero-centred">
        <div className="landing-hero-orb" aria-hidden="true">
          <span className="landing-glow" />
          <span className="landing-ripple" /><span className="landing-ripple landing-ripple-late" /><span className="landing-ripple landing-ripple-last" />
          <span className="landing-orb" />
        </div>
        <div className="relative flex max-w-[46rem] flex-col items-center gap-5 pt-6">
          <h1 className="landing-title landing-title-centred rise">The right opportunity is <strong>already out there.</strong></h1>
          <p className="rise rise-2 max-w-[31rem] text-[17px] leading-relaxed text-navy">Jobs, scholarships, internships, grants and so much more, all brought closer to you.</p>
          <Link href={SIGNUP} className="button rise rise-3 !min-h-[3.25rem] !px-8 !text-base">Get started</Link>
          <p className="rise rise-3 text-sm text-navy">Already have an account? <Link href="/login?side=seeker" className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">Log in</Link></p>
        </div>
      </section>

      <section aria-labelledby="experience-title" className="landing-reveal flex flex-col gap-8 pt-16 sm:pt-20">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="section-label section-label-centred">The OppScout experience</p>
          <h2 id="experience-title" className="landing-heading">From every listing to <strong>your best matches.</strong></h2>
          <p className="max-w-[34rem] text-[15px] leading-relaxed text-navy">How OppScout finds your matches.</p>
        </div>
        <LandingExperience />
      </section>

      <section aria-labelledby="why-title" className="landing-reveal flex flex-col gap-9 pt-16 sm:pt-20">
        <div className="flex flex-col gap-3">
          <p className="section-label">Why OppScout</p>
          <h2 id="why-title" className="landing-heading">Everything you need for your <strong>next step.</strong></h2>
        </div>
        <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => <li key={feature.title} className="landing-feature flex flex-col gap-3">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#B26A00" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{featureIcons[feature.icon]}</svg>
            <h3 className="text-[17px] font-bold text-ink">{feature.title}</h3>
            <p className="text-sm leading-relaxed text-navy">{feature.text}</p>
          </li>)}
        </ul>
      </section>

      <section aria-labelledby="publishers-title" className="landing-reveal landing-band mt-16 sm:mt-20">
        <span className="orb landing-band-orb" aria-hidden="true" />
        <div className="relative flex flex-1 basis-[22rem] flex-col gap-4">
          <p className="section-label section-label-dark">For publishers</p>
          <h2 id="publishers-title" className="landing-heading !text-white">Have an opportunity <strong>to share?</strong></h2>
          <p className="text-[15px] leading-relaxed text-slate-300">Reach qualified candidates across Uganda. Every listing is reviewed before seekers see it.</p>
          <Link href="/login?mode=signup&side=publisher&next=%2Fdashboard%2Fnew" className="button mt-1.5 self-start">Post an opportunity</Link>
          <p className="text-sm text-slate-300">Already posting? <Link href="/login?side=publisher" className="inline-flex min-h-11 items-center font-bold text-white underline underline-offset-4">Log in to your postings</Link></p>
        </div>
        <ul className="relative grid flex-1 basis-[22rem] gap-3.5">
          {promises.map(([title, text]) => <li key={title} className="rounded-[1.25rem] border border-white/10 bg-white/[.06] px-5 py-4">
            <span className="block text-[15px] font-bold">{title}</span>
            <span className="mt-1 block text-[13.5px] text-slate-300">{text}</span>
          </li>)}
        </ul>
      </section>

      <footer className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-6 text-sm text-navy">
        <AdminPortalTrigger initiallyOpen={unlock} />
        <nav aria-label="Legal" className="flex gap-3 text-[11px]"><Link href="/privacy" className="underline-offset-4 hover:underline">Privacy Policy</Link><Link href="/terms" className="underline-offset-4 hover:underline">Terms of Use</Link></nav>
      </footer>
    </main>
  );
}
