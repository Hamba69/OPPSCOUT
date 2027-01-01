import { Icon } from "@/components/custom-icon";

/** The card used by the short account steps: a title, a line of guidance and the step itself. */
export function AuthCard({ title, children, guidance }: { title: string; guidance: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  return <section className="mx-auto w-full max-w-[440px]">
    <div className="surface !rounded-[1.75rem] !p-7 sm:!p-9">
      <div className="text-center">
        <div className="orb mx-auto mb-3.5 size-12" aria-hidden="true" />
        <h1 className="!text-[1.625rem] !font-extrabold !leading-tight tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-navy">{guidance}</p>
      </div>
      {children}
    </div>
  </section>;
}

export function AuthButton({ busy, children }: { busy: boolean; children: React.ReactNode }): React.JSX.Element {
  return <button type="submit" className="mt-2 flex min-h-[3.125rem] w-full items-center justify-center gap-2 rounded-full bg-[#FFD43B] px-4 text-[15px] font-bold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_16px_rgba(230,170,0,0.25)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50" disabled={busy}>
    {busy ? "Please wait…" : children}{!busy && <Icon name="arrow" size={20} />}
  </button>;
}

export function AuthMessage({ children }: { children: string }): React.JSX.Element | null {
  return children ? <p className="rounded-2xl border border-navy/15 bg-cream p-3 text-sm font-semibold text-ink" role="status">{children}</p> : null;
}

/** One box for the whole code, so phones can fill it in from the email and pasting works. */
export function CodeField({ value, onChange }: { value: string; onChange: (code: string) => void }): React.JSX.Element {
  return <div>
    <label htmlFor="email-code" className="mb-1.5 block text-sm font-semibold text-ink">Code from the email</label>
    <input id="email-code" className="field w-full text-center !text-2xl font-bold tracking-[.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={12} required
      value={value} onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 10))} />
  </div>;
}

/** Posts to our API and returns what to tell the person when it fails, or null. */
export async function accountRequest(path: string, method: "POST" | "PUT", body: object): Promise<string | null> {
  try {
    const response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (response.ok) return null;
    const result = await response.json().catch(() => null) as { error?: { message?: string; code?: string } } | null;
    return result?.error?.code === "VALIDATION_ERROR" ? "Check what you typed and try again." : result?.error?.message ?? "Something went wrong. Please try again.";
  } catch {
    return "We could not connect. Check your internet connection and try again.";
  }
}
