"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { MATCHING_STEPS } from "@/components/matching-progress";

/** One plain-language line per OrbitMatch step, in the same order as MATCHING_STEPS. */
const STEP_DETAILS = [
  "We look through every reviewed opportunity open today.",
  "Anything you can't apply for, by level, field or location, is set aside.",
  "What is left is compared with your studies and skills.",
  "Your best matches come first, each with a score.",
] as const;

const STEP_MS = 2200;
/** One extra beat after the last step shows "Your matches are ready" before the loop restarts. */
const DONE = MATCHING_STEPS.length;

/**
 * "The OppScout experience": a small, looping walk through OrbitMatch's real steps, centred under a small
 * working orb. Visitors can click a step to jump to it. With reduced motion it shows the finished state, still.
 */
export function LandingExperience(): React.JSX.Element {
  const [step, setStep] = useState(0);
  const [still, setStill] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const start = useCallback(() => {
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setStep((current) => (current + 1) % (DONE + 1)), STEP_MS);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const settle = requestAnimationFrame(() => { setStill(true); setStep(DONE); });
      return () => cancelAnimationFrame(settle);
    }
    start();
    return () => window.clearInterval(timer.current);
  }, [start]);

  const done = step >= DONE;
  const progress = done ? 100 : (step + 1) * 22;

  function pick(index: number): void {
    setStep(index);
    if (!still) start();
  }

  return <div className="flex flex-col items-center gap-7 text-center">
    <div className="landing-mini-orb" aria-hidden="true">
      <span className="landing-glow" />
      <span className="landing-ripple" /><span className="landing-ripple landing-ripple-late" />
      <span className="landing-orb" />
    </div>
    <div aria-live="polite" className="flex flex-col items-center gap-1.5">
      <span className="text-[22px] font-extrabold text-ink">{done ? "Your matches are ready" : "Finding your matches…"}</span>
      <span className="text-[15px] text-navy">{done ? "Best fit first, every listing reviewed." : MATCHING_STEPS[step]}</span>
    </div>
    <div className="matching-track w-full max-w-[28rem]" aria-hidden="true"><div style={{ width: `${progress}%` }} /></div>
    <ol className="mt-2 grid w-full max-w-[64rem] gap-3 [grid-template-columns:repeat(auto-fit,minmax(13rem,1fr))]">
      {MATCHING_STEPS.map((title, index) => {
        const isDone = step > index;
        const active = step === index;
        return <li key={title} className="flex">
          <button type="button" onClick={() => pick(index)} aria-current={active ? "step" : undefined}
            className={`landing-step ${active ? "is-active" : ""} ${isDone ? "is-done" : ""}`}>
            <span className="landing-step-dot">{isDone ? "✓" : index + 1}</span>
            <span className="text-[15px] font-extrabold text-ink">{title}</span>
            <span className="text-[13.5px] leading-normal text-navy">{STEP_DETAILS[index]}</span>
          </button>
        </li>;
      })}
    </ol>
  </div>;
}
