import { Icon } from "@/components/app-shell";

const STEPS = ["Submitted", "In review", "Live"] as const;

/**
 * Shown after a publisher posts or saves a listing: where it is on its way to going live. Submitted is done,
 * In review glows like the orb while our team checks it, and Live is next.
 */
export function ReviewJourney({ edited = false }: { edited?: boolean }): React.JSX.Element {
  return <section role="status" className="review-journey" aria-labelledby="review-journey-title">
    <div className="flex flex-col gap-1">
      <h2 id="review-journey-title" className="text-[15px] font-extrabold text-ink">{edited ? "Your changes were saved." : "Thanks, your opportunity was submitted."}</h2>
      <p className="text-sm leading-relaxed text-navy">A reviewer will check it, and may call, email or WhatsApp you, before it goes live. This usually takes up to 2 working days.</p>
    </div>
    <ol className="review-steps" aria-label="Review progress">
      <span className="review-track" aria-hidden="true"><span /></span>
      {STEPS.map((label, index) => <li key={label} className={`review-step ${index === 0 ? "is-done" : index === 1 ? "is-active" : ""}`} aria-current={index === 1 ? "step" : undefined}>
        <span className="review-dot">{index === 0 ? <Icon name="check" size={12} strokeWidth={4} /> : index === 1 ? <span className="status-orb !size-3" aria-hidden="true" /> : null}</span>
        <span className="text-[13px] font-bold">{label}</span>
      </li>)}
    </ol>
  </section>;
}
