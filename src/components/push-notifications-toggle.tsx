"use client";

import { useEffect, useState } from "react";

import { currentSubscription, disablePush, enablePush, pushSupport, sendTestPush } from "@/lib/push-client";

type State = "loading" | "unsupported" | "ios-needs-install" | "blocked" | "off" | "on";

/** Turns phone/desktop notifications on or off for this device. Each device is set up separately. */
export function PushNotificationsToggle(): React.JSX.Element {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void (async () => {
      const support = pushSupport();
      if (support !== "supported") { setState(support); return; }
      if (Notification.permission === "denied") { setState("blocked"); return; }
      setState((await currentSubscription()) && Notification.permission === "granted" ? "on" : "off");
    })();
  }, []);

  async function turnOn(): Promise<void> {
    setBusy(true);
    setMessage("");
    const result = await enablePush();
    setBusy(false);
    if (result === "on") { setState("on"); setMessage("Notifications are on for this device."); return; }
    if (result === "denied") { setState(Notification.permission === "denied" ? "blocked" : "off"); setMessage("Notifications weren't allowed."); return; }
    if (result === "unauthorized") { setMessage("Your session ended. Log in again, then turn notifications on."); return; }
    setMessage("We couldn't turn on notifications. Please try again.");
  }

  async function turnOff(): Promise<void> {
    setBusy(true);
    await disablePush();
    setBusy(false);
    setState("off");
    setMessage("Notifications are off for this device.");
  }

  async function test(): Promise<void> {
    setBusy(true);
    const ok = await sendTestPush();
    setBusy(false);
    setMessage(ok ? "Test sent. It should appear in a few seconds." : "We couldn't send a test. Try turning notifications off and on again.");
  }

  return (
    <div className="card mt-4 space-y-3" aria-live="polite">
      <div>
        <p className="label !mb-0">Notifications on this device</p>
        {state === "loading" && <p className="mt-1 text-[13px] text-navy">Checking this device…</p>}
        {state === "on" && <p className="mt-1 text-[13px] text-navy">On. Alerts for strong matches and closing dates come straight to this device.</p>}
        {state === "off" && <p className="mt-1 text-[13px] text-navy">Get alerts on this phone or computer, even when OppScout is closed.</p>}
        {state === "blocked" && <p className="mt-1 text-[13px] text-navy">Notifications are blocked for OppScout. Allow them in your browser or phone settings, then come back here.</p>}
        {state === "ios-needs-install" && <p className="mt-1 text-[13px] text-navy">On iPhone, add OppScout to your home screen first: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. Open it from there and turn notifications on here.</p>}
        {state === "unsupported" && <p className="mt-1 text-[13px] text-navy">This browser can&apos;t show notifications. Try Chrome on Android, or add OppScout to your iPhone home screen.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {state === "off" && <button type="button" className="button" disabled={busy} onClick={() => void turnOn()}>{busy ? "Turning on…" : "Turn on notifications"}</button>}
        {state === "on" && <>
          <button type="button" className="button-secondary" disabled={busy} onClick={() => void test()}>Send a test</button>
          <button type="button" className="button-secondary" disabled={busy} onClick={() => void turnOff()}>Turn off on this device</button>
        </>}
      </div>
      {message && <p className="text-sm font-medium text-[#6B4E00]" role="status">{message}</p>}
    </div>
  );
}
