"use client";

import { useEffect, useState } from "react";

import { deviceIsOn, disablePush, enableMessage, enablePush, pushSupport, sendTestPush } from "@/lib/push-client";

type State = "loading" | "unsupported" | "ios-needs-install" | "blocked" | "off" | "on";

/** One switch: phone/desktop notifications on or off for this device. Each device is set up separately. */
export function PushNotificationsToggle(): React.JSX.Element {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    void (async () => {
      const support = pushSupport();
      if (support !== "supported") { setState(support); return; }
      if (Notification.permission === "denied") { setState("blocked"); return; }
      setState(await deviceIsOn() ? "on" : "off");
    })();
  }, []);

  async function change(): Promise<void> {
    setBusy(true);
    setMessage("");
    if (state === "on") {
      await disablePush();
      setState("off");
    } else {
      const result = await enablePush();
      setState(result === "on" ? "on" : result === "denied" ? "blocked" : "off");
      // "Blocked" already explains itself beside the switch. When it worked, a first notification says so.
      if (result === "on") { if (!(await sendTestPush())) setMessage("Notifications are on, but we could not send you a first one. Please try again later."); }
      else if (result !== "denied") setMessage(enableMessage(result));
    }
    setBusy(false);
  }

  const canSwitch = state === "on" || state === "off";
  return (
    <div className="surface" aria-live="polite">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id="push-switch-label" className="surface-title">Phone notifications</h2>
          <p id="push-switch-help" className="mt-1 text-[13px] text-navy">
            {state === "loading" ? "Checking this device…"
              : busy ? (state === "on" ? "Turning off…" : "Turning on…")
              : canSwitch ? "New matches and closing dates, sent to this device."
              : state === "blocked" ? "Notifications are blocked for OppScout. Allow them in your browser or phone settings, then come back here."
              : state === "ios-needs-install" ? <>On iPhone, add OppScout to your home screen first: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. Open it from there and turn notifications on here.</>
              : "This browser can't show notifications. Try Chrome on Android, or add OppScout to your iPhone home screen."}
          </p>
        </div>
        {(canSwitch || state === "loading") && <button type="button" role="switch" aria-checked={state === "on"} aria-labelledby="push-switch-label" aria-describedby="push-switch-help" disabled={!canSwitch || busy} onClick={() => void change()}
          className="inline-flex h-11 w-14 shrink-0 items-center justify-center disabled:opacity-50">
          <span className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors ${state === "on" ? "bg-[#0f766e]" : "bg-[#94a3b8]"}`}>
            <span className={`h-6 w-6 rounded-full bg-white shadow transition-transform ${state === "on" ? "translate-x-6" : ""}`} />
          </span>
        </button>}
      </div>
      {message && <p className="mt-3 text-sm font-medium text-[#6B4E00]" role="status">{message}</p>}
    </div>
  );
}
