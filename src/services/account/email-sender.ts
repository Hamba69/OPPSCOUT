import { z } from "zod";

import { AppError } from "@/core/errors/app-error";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { sendWithBrevo, type EmailMessage, type EmailSender } from "@/services/account/brevo";

/**
 * The sending account is kept in a private file store that only the server's own key can open, never in the code
 * (the repository is public). `npm run email:setup` writes it.
 */
export const SETTINGS_BUCKET = "oppscout-private-settings";
export const SETTINGS_FILE = "email-sender.json";

export const senderSchema = z.object({ apiKey: z.string().min(20), fromEmail: z.string().email(), fromName: z.string().min(1) });

const KEEP_MS = 5 * 60 * 1000;
let cached: { at: number; sender: EmailSender } | null = null;

async function loadSender(now = Date.now()): Promise<EmailSender> {
  if (cached && now - cached.at < KEEP_MS) return cached.sender;
  const { data, error } = await createServiceRoleClient().storage.from(SETTINGS_BUCKET).download(SETTINGS_FILE);
  const parsed = error || !data ? null : senderSchema.safeParse(JSON.parse(await data.text()));
  if (!parsed?.success) throw new AppError("We can't send email right now. Please try again later.", 503, "EMAIL_NOT_CONFIGURED");
  cached = { at: now, sender: parsed.data };
  return parsed.data;
}

export async function sendAccountEmail(message: EmailMessage): Promise<void> {
  const problem = await sendWithBrevo(await loadSender(), message);
  if (!problem) return;
  // The reason goes to the server log only; it never includes the address or the code.
  console.error("Account email was refused.", problem.replace(/[^\s@"]+@[^\s@"]+/g, "[email]"));
  throw new AppError("We couldn't send the email. Please try again in a few minutes.", 502, "EMAIL_PROVIDER_ERROR");
}

/** Fails for everyone alike when no sender is set up, before anything depends on who is asking. */
export async function requireEmailSender(): Promise<void> { await loadSender(); }
