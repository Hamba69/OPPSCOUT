"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { AuthButton, AuthCard, AuthMessage, CodeField, accountRequest } from "@/components/auth-card";
import { LEGAL } from "@/config/legal";
import { createClient } from "@/lib/supabase/client";

/** Two steps: the account's email, then the code sent to it. A right code opens the page for a new password. */
export function ForgotPasswordForm(): React.JSX.Element {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function request(): Promise<void> {
    setBusy(true);
    setMessage("");
    const problem = await accountRequest("/api/v1/account/password-code", "POST", { email: email.trim() });
    setBusy(false);
    if (problem) { setMessage(problem); return; }
    if (sent) setMessage("If a new code is due, it is on its way. You can ask once a minute.");
    setSent(true);
  }

  async function verify(): Promise<void> {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: "recovery" });
      if (error) {
        setMessage(/rate limit|too many/i.test(error.message) ? "Too many attempts. Please wait a few minutes and try again." : "That code isn't right, or it has expired. Check it, or ask for a new one.");
        return;
      }
      router.push("/reset-password");
    } catch {
      setMessage("We could not connect. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <AuthCard title={sent ? "Check your email" : "Forgot your password?"}
    guidance={sent ? <>If <strong className="break-all text-ink">{email.trim()}</strong> has an OppScout account, we sent it a code. Look in your spam folder too.</> : "Enter the email you signed up with and we'll send you a code."}>
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void (sent ? verify() : request()); }}>
      {sent
        ? <CodeField value={code} onChange={setCode} />
        : <div>
            <label htmlFor="forgot-email" className="mb-1.5 block text-sm font-semibold text-ink">Email</label>
            <input id="forgot-email" className="field w-full" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>}
      <AuthButton busy={busy}>{sent ? "Continue" : "Send me a code"}</AuthButton>
      <AuthMessage>{message}</AuthMessage>
    </form>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-semibold text-navy">
      {sent && <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => void request()}>Send a new code</button>}
      {sent && <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => { setSent(false); setCode(""); setMessage(""); }}>Change email</button>}
      <Link href="/login" className="underline underline-offset-2">Back to log in</Link>
    </div>
    {sent && <p className="mt-4 text-center text-xs leading-5 text-navy">Still nothing? Write to <a className="font-semibold underline underline-offset-2" href={`mailto:${LEGAL.privacyEmail}?subject=OppScout%20password%20help`}>{LEGAL.privacyEmail}</a> from the address you signed up with.</p>}
  </AuthCard>;
}
