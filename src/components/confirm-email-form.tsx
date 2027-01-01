"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { AuthButton, AuthCard, AuthMessage, CodeField, accountRequest } from "@/components/auth-card";

const PATH = "/api/v1/account/email-code";

/** Emails a code as the page opens and lets the person in once they type it. */
export function ConfirmEmailForm({ email, nextPath }: { email: string; nextPath: string }): React.JSX.Element {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void accountRequest(PATH, "POST", {}).then((problem) => { if (problem) setMessage(problem); });
  }, []);

  async function resend(): Promise<void> {
    setBusy(true);
    setCode("");
    setMessage(await accountRequest(PATH, "POST", {}) ?? "We've sent a code. If it isn't there in a minute, check your spam folder.");
    setBusy(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const problem = await accountRequest(PATH, "PUT", { code });
    setBusy(false);
    if (problem) { setMessage(problem); return; }
    router.push(nextPath);
    router.refresh();
  }

  return <AuthCard title="Check your email" guidance={<>We sent a 6-digit code to <strong className="break-all text-ink">{email}</strong>. Type it below. If you can&apos;t see it, look in your spam folder.</>}>
    <form className="mt-6 space-y-4" onSubmit={submit}>
      <CodeField value={code} onChange={setCode} />
      <AuthButton busy={busy}>Confirm my email</AuthButton>
      <AuthMessage>{message}</AuthMessage>
    </form>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-semibold text-navy">
      <button type="button" className="underline underline-offset-2" disabled={busy} onClick={() => void resend()}>Send a new code</button>
      <form action="/auth/logout" method="post"><button className="underline underline-offset-2">Wrong email? Sign out</button></form>
    </div>
  </AuthCard>;
}
