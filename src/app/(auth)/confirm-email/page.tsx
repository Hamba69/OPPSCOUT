import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ConfirmEmailForm } from "@/components/confirm-email-form";
import { getOptionalAuth, getPageUserEmail, pageEmailConfirmed } from "@/lib/auth";
import { localRedirectPath } from "@/lib/local-redirect";

export const metadata: Metadata = { title: "Confirm your email" };

export const dynamic = "force-dynamic";

/** The one-time check that the email address on the account belongs to the person using it. */
export default async function ConfirmEmailPage({ searchParams }: { searchParams: Promise<{ next?: string }> }): Promise<React.JSX.Element> {
  const nextPath = localRedirectPath((await searchParams).next) ?? "/feed";
  if (!await getOptionalAuth()) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (await pageEmailConfirmed()) redirect(nextPath);
  return <main className="relative min-h-[100dvh] overflow-hidden">
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-lg flex-col justify-center px-4 pb-10 pt-8 sm:px-6">
      <ConfirmEmailForm email={await getPageUserEmail() ?? ""} nextPath={nextPath} />
    </div>
  </main>;
}
