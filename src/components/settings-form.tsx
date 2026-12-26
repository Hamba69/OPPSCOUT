"use client";

import { useTransientMessage } from "@/hooks/use-transient-message";

export function SettingsForm({
  channel,
  secondaryChannels,
  frequency,
  enabled,
  available = ["email", "sms", "web"],
}: {
  channel: string;
  secondaryChannels: string[];
  frequency: string;
  enabled: boolean;
  /** The ways of reaching people that are set up on the server. */
  available?: Array<"web" | "email" | "sms">;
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
      setMessage(response.ok ? "Preferences saved." : response.status === 404 ? "Fill in and save your profile first, then choose your notifications." : "We could not save your preferences. Please try again.");
    } catch {
      setMessage("Could not connect. Please try saving your preferences again.");
    }
  }

  return (
    <form onSubmit={submit} className="card mt-4 space-y-4">
      <label>
        <span className="label">Best way to reach you</span>
        <select name="preferredChannel" defaultValue={(available as string[]).includes(channel) ? channel : "web"} className="field">
          {available.includes("email") && <option value="email">Email</option>}
          {available.includes("sms") && <option value="sms">SMS</option>}
          <option value="web">Notifications on my phone or computer</option>
        </select>
      </label>

      {available.length > 1 && <fieldset>
        <legend className="label">Also notify me through</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {(
            [
              ["web", "App notifications"],
              ["email", "Email"],
              ["sms", "SMS"],
            ] as const
          ).filter(([value]) => available.includes(value)).map(([value, name]) => (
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
      </fieldset>}

      <label>
        <span className="label">Notification frequency</span>
        <select name="frequency" defaultValue={frequency} className="field">
          <option value="instant">Whenever something suits me (checked every morning)</option>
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
        We check every morning. Reminders for closing dates come about 7 days, 3 days and 1 day before, and we limit
        how many alerts you get each day.
      </p>

      <button type="submit" className="button">
        Save preferences
      </button>

      {message && <p className="text-sm font-medium text-[#6B4E00]" role="status" aria-live="polite">{message}</p>}
    </form>
  );
}
