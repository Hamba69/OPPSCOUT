"use client";

import { useTransientMessage } from "@/hooks/use-transient-message";

export function SettingsForm({
  channel,
  secondaryChannels,
  frequency,
  enabled,
}: {
  channel: string;
  secondaryChannels: string[];
  frequency: string;
  enabled: boolean;
}): React.JSX.Element {
  const [message, setMessage] = useTransientMessage<string>();

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const secondary = ["web", "email", "sms"].filter(
      (value) => data.get(`secondary-${value}`) === "on" && value !== data.get("preferredChannel"),
    );
    try {
      const response = await fetch("/api/v1/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredChannel: ["email", "sms", "web"].includes(String(data.get("preferredChannel")))
            ? String(data.get("preferredChannel"))
            : "web",
          secondaryChannels: secondary,
          notificationFrequency: String(data.get("frequency")),
          notificationsEnabled: data.get("enabled") === "on",
        }),
      });
      setMessage(response.ok ? "Preferences saved." : "We could not save your preferences. Please try again.");
    } catch {
      setMessage("Could not connect. Please try saving your preferences again.");
    }
  }

  return (
    <form onSubmit={submit} className="card mt-4 space-y-4">
      <label>
        <span className="label">Best way to reach you</span>
        <select name="preferredChannel" defaultValue={["email", "sms", "web"].includes(channel) ? channel : "web"} className="field">
          <option value="email">Email</option>
          <option value="sms">SMS</option>
          <option value="web">In the app and on my phone</option>
        </select>
      </label>

      <fieldset>
        <legend className="label">Also notify me through</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {(
            [
              ["web", "App notifications"],
              ["email", "Email"],
              ["sms", "SMS"],
            ] as const
          ).map(([value, name]) => (
            <label
              key={value}
              className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-butter px-3 py-1.5 text-sm font-semibold text-ink"
            >
              <input
                className="size-4 accent-leaf"
                type="checkbox"
                name={`secondary-${value}`}
                defaultChecked={secondaryChannels.includes(value)}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      <label>
        <span className="label">Notification frequency</span>
        <select name="frequency" defaultValue={frequency} className="field">
          <option value="instant">Instant, for important matches</option>
          <option value="daily">Daily digest</option>
          <option value="weekly">Weekly digest</option>
        </select>
      </label>

      <label className="flex items-start gap-2.5 rounded-xl border border-ink/10 bg-butter/80 px-3 py-2.5 text-sm font-semibold text-ink">
        <input
          className="mt-0.5 size-4 shrink-0 accent-leaf"
          type="checkbox"
          name="enabled"
          defaultChecked={enabled}
        />
        <span>Send reminders for strong matches and closing dates</span>
      </label>

      <p className="text-xs leading-5 text-navy">
        We cap daily alerts, avoid duplicates for 48 hours, and only send deadline reminders at 7 days, 3
        days, and 24 hours. Major changes to saved opportunities are always highlighted.
      </p>

      <button type="submit" className="button">
        Save preferences
      </button>

      {message && <p className="text-sm font-medium text-[#6B4E00]" role="status" aria-live="polite">{message}</p>}
    </form>
  );
}
