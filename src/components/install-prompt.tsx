"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { enablePush, isIos, isStandalone, pushSupport, registerServiceWorker } from "@/lib/push-client";

/** Chrome's install event; not in TypeScript's DOM types yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Banner = "install" | "ios-install" | "notify" | null;

const SNOOZE_DAYS = 14;
const INSTALL_KEY = "oppscout.install-dismissed-at";
const NOTIFY_KEY = "oppscout.notify-dismissed-at";
// Pages for signed-in seekers, where turning on notifications makes sense.
const SIGNED_IN_PATHS = ["/feed", "/saved", "/opportunities", "/opportunity", "/profile", "/settings"];
// Browsing pages only: the banner would cover the front page, and the fields on the forms.
const INSTALL_PATHS = ["/feed", "/opportunities", "/saved"];

function snoozed(key: string): boolean {
  try {
    const at = Number(window.localStorage.getItem(key));
    return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

function snooze(key: string): void {
  try { window.localStorage.setItem(key, String(Date.now())); } catch { /* private mode: the banner may come back */ }
}

const startsWithAny = (pathname: string, paths: string[]): boolean => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));

const noSubscription = (): (() => void) => () => undefined;

/** Which invitation fits this page and device, if any. Only runs in the browser. */
function bannerFor(pathname: string, canInstall: boolean): Banner {
  if (isStandalone()) {
    const askToNotify = startsWithAny(pathname, SIGNED_IN_PATHS) && pushSupport() === "supported" && Notification.permission === "default" && !snoozed(NOTIFY_KEY);
    return askToNotify ? "notify" : null;
  }
  if (!startsWithAny(pathname, INSTALL_PATHS) || snoozed(INSTALL_KEY)) return null;
  if (canInstall) return "install";
  return isIos() ? "ios-install" : null;
}

/**
 * Registers the service worker and invites people to install OppScout on their phone, then, once it is installed,
 * to turn on notifications. Android and desktop Chrome get a one-tap Install button; iPhone, where Safari has no
 * install button, gets the two steps to add it from the Share menu.
 */
export function InstallPrompt(): React.JSX.Element | null {
  const pathname = usePathname() ?? "/";
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [closed, setClosed] = useState(false);
  // While turning notifications on, keep the banner up to show the result even after permission changes.
  const [pinned, setPinned] = useState<Banner>(null);
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void registerServiceWorker();
    const onPrompt = (event: Event): void => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = (): void => { setInstallEvent(null); setClosed(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const banner: Banner = closed || !inBrowser ? null : pinned ?? bannerFor(pathname, installEvent !== null);

  if (!banner) return null;

  async function install(): Promise<void> {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === "dismissed") snooze(INSTALL_KEY);
    setClosed(true);
  }

  async function turnOn(): Promise<void> {
    setBusy(true);
    setPinned("notify");
    const result = await enablePush();
    setBusy(false);
    if (result === "on") { setMessage("Notifications are on."); window.setTimeout(() => setClosed(true), 2500); return; }
    if (result === "denied") { snooze(NOTIFY_KEY); setMessage("Notifications are blocked. You can allow them in your phone's settings for OppScout."); return; }
    if (result === "unauthorized") { setMessage("Log in first, then turn on notifications from Settings."); return; }
    setMessage("We couldn't turn on notifications. Try again from Settings.");
  }

  function close(): void {
    snooze(banner === "notify" ? NOTIFY_KEY : INSTALL_KEY);
    setClosed(true);
  }

  const title = banner === "notify" ? "Don't miss a deadline" : "Get the OppScout app";
  return (
    <div role="dialog" aria-labelledby="install-prompt-title" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-50 mx-auto max-w-md md:bottom-6">
      <div className="surface !p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <Image src="/icon-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1">
            <p id="install-prompt-title" className="text-sm font-bold text-ink">{title}</p>
            {banner === "install" && <p className="mt-0.5 text-[13px] leading-5 text-navy">Install OppScout on your home screen to open it in one tap and get alerts for strong matches and closing dates.</p>}
            {banner === "ios-install" && <p className="mt-0.5 text-[13px] leading-5 text-navy">Tap the <strong>Share</strong> button <span aria-hidden="true">(□↑)</span> in Safari, then <strong>Add to Home Screen</strong>. Open OppScout from your home screen to turn on alerts.</p>}
            {banner === "notify" && <p className="mt-0.5 text-[13px] leading-5 text-navy">Turn on notifications and we&apos;ll tell you about strong matches and closing dates. You can change this anytime in <Link className="underline" href="/settings">Settings</Link>.</p>}
            {message && <p className="mt-2 text-[13px] font-semibold text-[#6B4E00]" role="status" aria-live="polite">{message}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {banner === "install" && <button type="button" className="button" onClick={() => void install()}>Install</button>}
              {banner === "notify" && <button type="button" className="button" disabled={busy} onClick={() => void turnOn()}>{busy ? "Turning on…" : "Turn on notifications"}</button>}
              <button type="button" className="button-secondary" onClick={close}>{banner === "ios-install" ? "Got it" : "Not now"}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
