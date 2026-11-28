"use client";

import { useEffect, useState } from "react";

import { MATCHING_STEPS } from "@/components/matching-progress";

/** Illustrative rows only: no real listings, so nothing here can go out of date. */
const EXAMPLE_ROWS = [
  { title: "A graduate role in your field", detail: "Ranked by how well it fits you", score: 92 },
  { title: "A scholarship you qualify for", detail: "Only listings you are eligible for", score: 87 },
  { title: "A course that builds your skills", detail: "Reviewed by our team first", score: 78 },
] as const;

/**
 * The landing page's floating product preview: an example "Today's matches" card whose scores count up,
 * and a dark card where the working orb runs through OrbitMatch's real steps.
 */
export function LandingPreview(): React.JSX.Element {
  const [elapsed, setElapsed] = useState(0);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Reduced motion: show the final numbers straight away, without counting up.
      const settle = requestAnimationFrame(() => { setElapsed(99); setStep(MATCHING_STEPS.length - 1); });
      return () => cancelAnimationFrame(settle);
    }
    const start = performance.now();
    const count = window.setInterval(() => {
      const seconds = (performance.now() - start) / 1000;
      setElapsed(seconds);
      if (seconds > 3) window.clearInterval(count);
    }, 30);
    const steps = window.setInterval(() => setStep((current) => (current + 1) % MATCHING_STEPS.length), 1400);
    return () => { window.clearInterval(count); window.clearInterval(steps); };
  }, []);

  const shown = (score: number, index: number): number => {
    const progress = Math.max(0, Math.min(1, (elapsed - 0.7 - index * 0.15) / 1.1));
    return Math.round(score * (1 - (1 - progress) ** 3));
  };

  return <div className="landing-preview" aria-hidden="true">
    <div className="landing-card landing-float glass-card">
      <span className="briefing-eyebrow">Today&apos;s matches</span>
      {EXAMPLE_ROWS.map((row, index) => <div key={row.title} className={`landing-row rise rise-${index + 2}`}>
        <span className="org-mark !size-10" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-bold text-ink">{row.title}</span>
          <span className="block text-[11.5px] text-navy">{row.detail}</span>
        </span>
        <span className="text-[13px] font-extrabold text-[#436200]">{shown(row.score, index)}%</span>
      </div>)}
      <span className="landing-example self-start">Example preview</span>
    </div>
    <div className="landing-working landing-float landing-float-late">
      <div className="briefing-orb !size-11"><span className="orb-ripple" /><span className="orb-ripple orb-ripple-late" /><span className="orb orb-working" /></div>
      <span className="flex flex-col gap-0.5">
        <span className="text-[13.5px] font-extrabold">Finding your matches…</span>
        <span className="text-[11.5px] text-slate-300">{MATCHING_STEPS[step]}</span>
      </span>
    </div>
  </div>;
}
