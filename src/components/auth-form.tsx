"use client";

import { Icon } from "@/components/custom-icon";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import Link from "next/link";

import { LEGAL } from "@/config/legal";
import { homeSideForSignup } from "@/lib/auth-area";
import { authErrorMessage, isUnconfirmedEmail } from "@/lib/auth-message";
import { dateOfBirthProblem } from "@/lib/date-of-birth";
import { emailProblem, emailSuggestion } from "@/lib/email-check";
import { MIN_PASSWORD_LENGTH, PASSWORD_HINT, validateSignupPassword } from "@/lib/password";
import { createClient } from "@/lib/supabase/client";

function MailIcon(): React.JSX.Element { return <Icon name="mail" size={20} />; }

function LockIcon(): React.JSX.Element { return <Icon name="lock" size={20} />; }

/** Asks the server whether the email's provider exists and takes email. If the check cannot run, the address passes. */
async function serverEmailProblem(email: string): Promise<string | null> {
  try {
    const response = await fetch("/api/v1/account/email-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }), signal: AbortSignal.timeout(6_000) });
    if (!response.ok) return null;
    const body = await response.json() as { data?: { problem?: unknown } };
    return typeof body.data?.problem === "string" ? body.data.problem : null;
  } catch {
    return null;
  }
}

/** `reason` explains why the person was asked to log in or sign up (e.g. they tapped "Jobs" on the home page). */
/** `nextPath` is where signing in leads; `signupPath` is where a new account leads (the profile, unless a page asked for one). */
export function AuthForm({ nextPath, signupPath = nextPath, initialMode = "signin", reason = null }: { nextPath: string; signupPath?: string; initialMode?: "signin" | "signup"; reason?: string | null }): React.JSX.Element {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  /** A likely correction for a mistyped address, and the address it was offered for. */
  const [suggestion, setSuggestion] = useState<{ from: string; to: string } | null>(null);

  async function recoverPassword(): Promise<void> {
    if (!emailInput.current?.reportValidity()) return;
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(emailInput.current.value.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      setMessage(error ? authErrorMessage(error) : "Check your email for a link to reset your password.");
      setRecoverySent(true);
    } catch {
      setMessage("Unable to send a reset email. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    let supabase;
    try {
      supabase = createClient();
    } catch {
      setBusy(false);
      setMessage("Authentication is not configured yet.");
      return;
    }
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) {
        setMessage(authErrorMessage(error));
        setConfirmationPending(isUnconfirmedEmail(error));
        return;
      }
      router.push(nextPath);
      router.refresh();
      return;
    }
    // OppScout is adults only. The proxy and API enforce this too; checking here gives a clear message first.
    const dateOfBirth = String(data.get("dateOfBirth") ?? "");
    const birthProblem = dateOfBirthProblem(dateOfBirth);
    if (birthProblem) {
      setBusy(false);
      setMessage(birthProblem);
      return;
    }
    if (data.get("consent") !== "on") {
      setBusy(false);
      setMessage("Please agree to the Terms of Use and Privacy Policy to create an account.");
      return;
    }
    const passwordError = validateSignupPassword(password);
    if (passwordError) {
      setBusy(false);
      setMessage(passwordError);
      return;
    }
    // Offered once: pressing "Create account" again keeps the address as typed.
    const meant = suggestion?.from === email ? null : emailSuggestion(email);
    setSuggestion(meant ? { from: email, to: meant } : null);
    if (meant) {
      setBusy(false);
      return;
    }
    const badEmail = emailProblem(email) ?? await serverEmailProblem(email);
    if (badEmail) {
      setBusy(false);
      setMessage(badEmail);
      emailInput.current?.focus();
      return;
    }
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(signupPath)}`;
    const { data: result, error } = await supabase.auth.signUp({
      email,
      password,
      // Record what the person agreed to, and when, with their account.
      options: { emailRedirectTo: redirectTo, data: {
        dateOfBirth,
        termsVersion: LEGAL.termsVersion,
        privacyVersion: LEGAL.privacyVersion,
        termsAcceptedAt: new Date().toISOString(),
        adultConfirmedAt: new Date().toISOString(),
        consentToStorageOutsideUganda: true,
        // The side this account is set up as; every sign-in opens it.
        homeSide: homeSideForSignup(signupPath),
      },
      },
    });
    setBusy(false);
    if (error) {
      setMessage(authErrorMessage(error));
      return;
    }
    // With email confirmation on, Supabase answers a sign-up for an existing account as if it worked, with no
    // identities, and sends nothing. Say so, or the person waits for an email that never comes.
    if (!result.session && result.user?.identities?.length === 0) {
      setMessage("There is already an account with this email. Log in instead, or choose “Forgot password?” there.");
      return;
    }
    if (result.session) {
      router.push(signupPath);
      router.refresh();
    } else {
      setConfirmationPending(true);
      setMessage(`We sent a link to ${email.trim()}. Open it to confirm your account, then log in. If it does not arrive in a few minutes, check your spam folder or resend it below.`);
    }
  }

  async function resendConfirmation(): Promise<void> {
    if (!emailInput.current?.reportValidity()) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().auth.resend({
        type: "signup",
        email: emailInput.current.value.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(signupPath)}`,
        },
      });
      setMessage(error ? authErrorMessage(error) : "Confirmation email resent. Check your inbox and spam folder.");
    } catch {
      setMessage("Unable to resend the confirmation email. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  const isSignin = mode === "signin";

  return (
    <section className="mx-auto w-full max-w-[440px]">
      <div className="surface !rounded-[1.75rem] !p-7 sm:!p-9">
        <div className="text-center">
          <div className="orb mx-auto mb-3.5 size-12" aria-hidden="true" />
          <h1 className="!text-[1.625rem] !font-extrabold !leading-tight tracking-tight text-ink">
            {isSignin ? "Welcome back" : "Create your account"}
          </h1>
          {reason
            ? <p className="mt-2 text-sm leading-6 text-navy">{reason}</p>
            : !isSignin && <p className="mt-2 text-sm leading-6 text-navy">It&apos;s free and takes a minute.</p>}
        </div>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          {/* Email */}
          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-sm font-semibold text-ink">
              Email
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
                <MailIcon />
              </span>
              <input
                id="auth-email"
                ref={emailInput}
                className="w-full rounded-2xl border border-ink/10 bg-white/70 backdrop-blur-md focus:bg-white py-3.5 pl-11 pr-4 text-ink outline-none transition placeholder:text-navy/45 hover:border-honey hover:ring-4 hover:ring-honey/30 focus:border-amber focus:ring-4 focus:ring-amber/40"
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                onChange={() => setSuggestion(null)}
                required
              />
            </div>
            {suggestion && !isSignin && (
              <p className="mt-2 rounded-2xl border border-navy/15 bg-cream p-3 text-sm leading-6 text-ink" role="alert">
                Did you mean{" "}
                <button type="button" className="break-all font-bold underline underline-offset-2" onClick={() => {
                  if (emailInput.current) emailInput.current.value = suggestion.to;
                  setSuggestion(null);
                }}>{suggestion.to}</button>? Tap it to use it. If yours is right, press Create account again.
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="auth-password" className="block text-sm font-semibold text-ink">
                Password
              </label>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
                <LockIcon />
              </span>
              <input
                id="auth-password"
                className="w-full rounded-2xl border border-ink/10 bg-white/70 backdrop-blur-md focus:bg-white py-3.5 pl-11 pr-16 text-ink outline-none transition placeholder:text-navy/45 hover:border-honey hover:ring-4 hover:ring-honey/30 focus:border-amber focus:ring-4 focus:ring-amber/40"
                type={showPassword ? "text" : "password"}
                name="password"
                minLength={isSignin ? undefined : MIN_PASSWORD_LENGTH}
                autoComplete={isSignin ? "current-password" : "new-password"}
                placeholder={isSignin ? "Enter your password" : "Create a password"}
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-navy transition hover:text-ink"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {isSignin && (
              <button
                type="button"
                className="ml-auto mt-1.5 block text-sm font-semibold text-navy underline underline-offset-2 transition hover:text-ink"
                disabled={busy}
                onClick={recoverPassword}
              >
                Forgot password?
              </button>
            )}
            {!isSignin && (
              <p className="mt-1.5 text-xs text-navy/70">{PASSWORD_HINT}</p>
            )}
          </div>

          {!isSignin && (
            <div>
              <label htmlFor="auth-dob" className="mb-1.5 block text-sm font-semibold text-ink">Date of birth</label>
              <input
                id="auth-dob"
                className="w-full rounded-2xl border border-ink/10 bg-white/70 backdrop-blur-md focus:bg-white px-4 py-3.5 text-ink outline-none transition hover:border-honey hover:ring-4 hover:ring-honey/30 focus:border-amber focus:ring-4 focus:ring-amber/40"
                type="date"
                name="dateOfBirth"
                autoComplete="bday"
                max={new Date().toISOString().slice(0, 10)}
                required
              />
            </div>
          )}

          {!isSignin && (
            <label className="flex items-start gap-3 text-sm leading-6 text-ink">
              <input type="checkbox" name="consent" required className="mt-1 size-4 shrink-0 accent-leaf" />
              <span>I agree to the <Link href="/terms" target="_blank" className="font-semibold underline underline-offset-2">Terms of Use</Link> and <Link href="/privacy" target="_blank" className="font-semibold underline underline-offset-2">Privacy Policy</Link>, including my data being stored by OppScout&apos;s service providers outside Uganda, and confirm I am 18 or older.</span>
            </label>
          )}

          <button
            type="submit"
            className="mt-2 flex min-h-[3.125rem] w-full items-center justify-center gap-2 rounded-full bg-[#FFD43B] px-4 text-[15px] font-bold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_6px_16px_rgba(230,170,0,0.25)] transition hover:brightness-105 active:translate-y-px focus:outline-none focus-visible:ring-4 focus-visible:ring-amber/40 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
          >
            {busy ? "Please wait…" : isSignin ? "Log in" : "Create account"}
            {!busy && (
              <Icon name="arrow" size={20} />
            )}
          </button>

          {confirmationPending && (
            <button
              type="button"
              className="w-full text-center text-sm font-bold text-navy underline underline-offset-4"
              disabled={busy}
              onClick={resendConfirmation}
            >
              Resend confirmation email
            </button>
          )}

          {message && (
            <p
              className="rounded-2xl border border-navy/15 bg-cream p-3 text-sm font-semibold text-ink"
              role="status"
            >
              {message}
            </p>
          )}
          {recoverySent && isSignin && (
            <p className="text-sm leading-6 text-navy">
              No email after a few minutes? Check your spam folder. If it is not there, write to{" "}
              <a className="font-semibold text-ink underline underline-offset-2" href={`mailto:${LEGAL.privacyEmail}?subject=OppScout%20password%20help`}>{LEGAL.privacyEmail}</a>{" "}
              from the email address you signed up with, and we will help you back in.
            </p>
          )}
        </form>

        {/* Footer switch */}
        <div className="mt-6 border-t border-ink/[0.06] pt-5 text-center text-sm text-navy">
          {isSignin ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="font-bold text-ink underline underline-offset-2 transition hover:text-navy"
                disabled={busy}
                onClick={() => {
                  setMode("signup");
                  setConfirmationPending(false);
                  setMessage("");
                  setSuggestion(null);
                  setShowPassword(false);
                }}
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="font-bold text-ink underline underline-offset-2 transition hover:text-navy"
                disabled={busy}
                onClick={() => {
                  setMode("signin");
                  setConfirmationPending(false);
                  setMessage("");
                  setSuggestion(null);
                  setShowPassword(false);
                }}
              >
                Log in
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
