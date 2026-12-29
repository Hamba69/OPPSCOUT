import type { Metadata } from "next";
import Link from "next/link";

import { PushNotificationsToggle } from "@/components/push-notifications-toggle";
import { AccountDataActions } from "@/components/account-data-actions";
import { ProfileArea } from "@/components/profile-area";
import { getPageUserEmail, requirePageAuth } from "@/lib/auth";
import { getRepository } from "@/lib/repository";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account" };

export default async function SettingsPage(): Promise<React.JSX.Element> {
  const auth = await requirePageAuth(["user", "organization", "admin"]);
  const { userId } = auth;
  const profile = await (await getRepository()).getProfile(userId);
  return <main className="page-fill animate-in flex flex-col gap-6">
    <ProfileArea active="account" title="Settings">
      <section className="surface flex flex-wrap items-center justify-between gap-4" aria-labelledby="account-settings">
        <div className="min-w-0">
          <h2 id="account-settings" className="surface-title">Account</h2>
          <p className="mt-2 break-words text-sm font-semibold text-ink">{(await getPageUserEmail()) ?? profile?.email ?? "Your signed-in account"}</p>
        </div>
        <Link href="/reset-password?returnTo=%2Fsettings" className="button-secondary button-tone tone-teal">Change password</Link>
      </section>
      <PushNotificationsToggle />
      <section className="surface" aria-labelledby="your-data">
        <h2 id="your-data" className="surface-title">Your data</h2>
        <div className="mt-3"><AccountDataActions /></div>
        <p className="mt-4 text-xs text-navy">How we use your data: <Link className="underline" href="/privacy">Privacy Policy</Link> · <Link className="underline" href="/terms">Terms of Use</Link></p>
      </section>
      <section className="surface" aria-labelledby="switch-to-publishing">
        <h2 id="switch-to-publishing" className="surface-title">Have an opportunity to share?</h2>
        <p className="mt-3 text-[13px] leading-6 text-navy">Use the same account to post jobs, scholarships and other opportunities for others. Our team reviews every post before it goes live.</p>
        <Link href="/dashboard" className="button-secondary button-tone tone-violet mt-4">Switch to publishing</Link>
      </section>
    </ProfileArea>
  </main>;
}
