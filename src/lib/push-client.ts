"use client";

/** Browser helpers for installing OppScout and turning push notifications on and off. */

export type PushSupport = "supported" | "ios-needs-install" | "unsupported";
export type EnableResult = "on" | "denied" | "dismissed" | "unauthorized" | "profile-needed" | "not-ready" | "worker" | "push-service" | "offline" | "unavailable" | "error";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches === true
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone and iPad, including iPads that report themselves as a Mac. */
export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** On iPhone, web push only works once OppScout has been added to the home screen (iOS 16.4 and later). */
export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIos() && !isStandalone()) return "ios-needs-install";
  return capable && PUBLIC_KEY ? "supported" : "unsupported";
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    return null;
  }
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "supported") return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Stops waiting after `ms`: several of these browser calls can hang for good, leaving the button on "Turning on…". */
function within<T>(ms: number, work: Promise<T>, reason: EnableResult): Promise<T> {
  let timer: number | undefined;
  const late = new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new PushProblem(reason)), ms); });
  return Promise.race([work, late]).finally(() => window.clearTimeout(timer));
}

class PushProblem extends Error {
  public constructor(public readonly result: EnableResult) { super(result); }
}

/** A registration whose worker is running, or a clear failure. */
async function runningWorker(): Promise<ServiceWorkerRegistration> {
  if (!(await within(10_000, registerServiceWorker(), "worker"))) throw new PushProblem("worker");
  return within(10_000, navigator.serviceWorker.ready, "worker");
}

function sameKey(subscription: PushSubscription, key: Uint8Array): boolean {
  const used = subscription.options?.applicationServerKey;
  if (!used) return true; // Not reported by this browser.
  const bytes = new Uint8Array(used);
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index]);
}

async function subscribe(registration: ServiceWorkerRegistration): Promise<PushSubscription> {
  const key = keyBytes(PUBLIC_KEY);
  const existing = await registration.pushManager.getSubscription();
  if (existing && sameKey(existing, key)) return existing;
  // Made with an older key: our messages to it would be refused.
  if (existing) await existing.unsubscribe();
  try { return await within(20_000, registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), "push-service"); }
  catch (error) {
    if (error instanceof PushProblem) throw error;
    throw new PushProblem(error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "push-service");
  }
}

async function saveSubscription(subscription: PushSubscription, recheck = false): Promise<EnableResult> {
  try {
    const response = await fetch("/api/v1/notifications/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(recheck ? { ...subscription.toJSON(), recheck } : subscription.toJSON()),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      // A check can find the device saved but alerts switched off for the whole account.
      const body = recheck ? await response.json().catch(() => null) as { data?: { subscribed?: boolean } } | null : null;
      return body?.data?.subscribed === false ? "dismissed" : "on";
    }
    if (response.status === 401 || response.status === 403) return "unauthorized";
    if (response.status === 409) return "profile-needed";
    return response.status === 503 ? "not-ready" : "error";
  } catch {
    return "offline";
  }
}

/** Asks permission (this must run from a tap), subscribes this device and saves it to the account. Always finishes. */
export async function enablePush(): Promise<EnableResult> {
  if (pushSupport() !== "supported") return "unavailable";
  try {
    const permission = await within(60_000, Notification.requestPermission(), "dismissed");
    if (permission !== "granted") return permission === "denied" ? "denied" : "dismissed";
    const subscription = await subscribe(await runningWorker());
    const result = await saveSubscription(subscription);
    // A device we could not save would look switched on here but never receive anything.
    if (result !== "on") await subscription.unsubscribe().catch(() => undefined);
    return result;
  } catch (error) {
    return error instanceof PushProblem ? error.result : "error";
  }
}

/** Whether this device really gets notifications: subscribed here and saved on the account that is signed in now. */
export async function deviceIsOn(): Promise<boolean> {
  if (pushSupport() !== "supported" || Notification.permission !== "granted") return false;
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription || !sameKey(subscription, keyBytes(PUBLIC_KEY))) return false;
  const result = await saveSubscription(subscription, true);
  return result === "on" || result === "offline";
}

/** What to tell someone after they tap "Turn on notifications". */
export function enableMessage(result: EnableResult): string {
  switch (result) {
    case "on": return "Notifications are on for this device.";
    case "denied": return "Notifications are blocked for OppScout. Allow them in your browser or phone settings, then try again.";
    case "dismissed": return "Nothing was turned on, because permission was not given. Tap the button again and choose Allow.";
    case "unauthorized": return "Your session ended. Log in again, then turn notifications on.";
    case "profile-needed": return "Fill in and save your profile first, then turn notifications on.";
    case "not-ready": return "Notifications are not available on OppScout yet. Please try again another day.";
    case "worker": return "Your browser could not start notifications. Close OppScout completely, open it again and retry.";
    case "push-service": return "Your browser refused notifications. Turn off private browsing or any ad blocker, or try Chrome.";
    case "offline": return "We could not connect. Check your internet connection and try again.";
    case "unavailable": return "This browser cannot show notifications.";
    default: return "We could not turn on notifications. Please try again later.";
  }
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await fetch("/api/v1/notifications/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => undefined);
  await subscription.unsubscribe().catch(() => undefined);
}

export async function sendTestPush(): Promise<boolean> {
  try {
    return (await fetch("/api/v1/notifications/push/test", { method: "POST" })).ok;
  } catch {
    return false;
  }
}
