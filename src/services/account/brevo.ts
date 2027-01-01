/** Sending one email through Brevo. No "server-only" here, so the setup command can use it too. */
export interface EmailSender { apiKey: string; fromEmail: string; fromName: string }
export interface EmailMessage { to: string; subject: string; text: string; html: string }

/** Returns null when Brevo accepted the message, or what it said when it did not. */
export async function sendWithBrevo(sender: EmailSender, message: EmailMessage, fetcher: typeof fetch = fetch): Promise<string | null> {
  const response = await fetcher("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": sender.apiKey, "content-type": "application/json", accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      sender: { name: sender.fromName, email: sender.fromEmail },
      replyTo: { name: sender.fromName, email: sender.fromEmail },
      to: [{ email: message.to }], subject: message.subject, textContent: message.text, htmlContent: message.html,
    }),
  });
  return response.ok ? null : `${response.status} ${(await response.text()).slice(0, 300)}`;
}

/** The email that carries a code: the code large enough to read at a glance, and nothing to click. */
export function codeEmail(to: string, code: string, purpose: "confirm" | "reset", minutes: number | null): EmailMessage {
  const reason = purpose === "confirm" ? "Use this code to confirm your email address on OppScout." : "Use this code to choose a new OppScout password.";
  const ignore = purpose === "confirm"
    ? "If you did not create an OppScout account, you can ignore this email."
    : "If you did not ask for a new password, you can ignore this email. Your password has not changed.";
  const expiry = `It works for ${minutes ? `${minutes} minutes` : "a short time"}. Never share it with anyone: OppScout will never ask you for it.`;
  return {
    to,
    subject: `${code} is your OppScout code`,
    text: `${reason}\n\n${code}\n\n${expiry}\n\n${ignore}\n\nOppScout`,
    html: `<div style="font-family:Arial,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#1e293b;font-size:15px;line-height:1.6"><p style="font-size:18px;font-weight:bold;margin:0 0 16px">OppScout</p><p>${reason}</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#fff3c4;border-radius:16px;padding:16px;text-align:center;margin:20px 0">${code}</p><p>${expiry}</p><p style="color:#5b6576;font-size:13px">${ignore}</p></div>`,
  };
}
