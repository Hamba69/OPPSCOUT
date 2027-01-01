/**
 * Connects the email account OppScout sends codes from. Run once: npm run email:setup
 * Asks for the Brevo key (hidden while typing), sends a test email, and saves the key only after the test arrives.
 * It goes into a private file store that only the server's own key can open: never into the code, which is public.
 */
import { loadEnvConfig } from "@next/env";
import { createInterface } from "node:readline";

import { createServiceRoleClient } from "@/lib/supabase/admin";
import { codeEmail, sendWithBrevo } from "@/services/account/brevo";
import { SETTINGS_BUCKET, SETTINGS_FILE, senderSchema } from "@/services/account/email-sender";

loadEnvConfig(process.cwd());

function ask(question: string, hidden = false): Promise<string> {
  const reader = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    reader.question(question, (answer) => { reader.close(); if (hidden) process.stdout.write("\n"); resolve(answer.trim()); });
    // Typed or pasted characters are not echoed.
    if (hidden) (reader as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = () => undefined;
  });
}

/** Takes one key out of what was pasted: nothing shows on screen, so people often paste twice or catch extra text. */
export function tidyKey(pasted: string): string {
  const text = pasted.replace(/\s+/g, "");
  const start = text.indexOf("xkeysib-");
  if (start < 0) return "";
  const next = text.indexOf("xkeysib-", start + 1);
  return text.slice(start, next < 0 ? undefined : next).replace(/[^A-Za-z0-9-].*$/, "");
}

async function main(): Promise<void> {
  const fromEmail = await ask("Email address you verified as a sender in Brevo [twezitech@gmail.com]: ") || "twezitech@gmail.com";
  const apiKey = tidyKey(await ask("Paste your Brevo API key ONCE, then press Enter (nothing will show): ", true));
  if (!apiKey) throw new Error("No API key found in what you pasted. It starts with xkeysib- (choose API keys in Brevo, not SMTP). Copy it again and rerun this command.");
  console.log(`Got a key with ${apiKey.length} characters.${apiKey.length < 80 ? " That looks too short: a full key has about 89. Make a new one in Brevo and use its copy button." : ""}`);
  const sender = senderSchema.safeParse({ apiKey, fromEmail, fromName: "OppScout" });
  if (!sender.success) throw new Error("That does not look right. Check the sender address and the key, then run this again.");
  const to = await ask("Send a test to which email address? Use a different one from the sender: ");
  const problem = await sendWithBrevo(sender.data, codeEmail(to, "123456", "confirm", 15));
  if (problem?.includes("Key not found")) throw new Error("Brevo does not know this key, so nothing was saved. Make a new API key in Brevo, press its copy button, and run this again.");
  if (problem) throw new Error(`Brevo refused the test, so nothing was saved.\n${problem}`);
  const arrived = await ask(`Sent. Open ${to} (look in spam too). Did it arrive? Type yes or no: `);
  if (!/^y/i.test(arrived)) throw new Error("Nothing was saved. Wait a few minutes, check spam, then run this again.");

  const storage = createServiceRoleClient().storage;
  const { data: bucket } = await storage.getBucket(SETTINGS_BUCKET);
  if (bucket?.public) throw new Error(`The store ${SETTINGS_BUCKET} is public, so the key was not saved.`);
  if (!bucket) {
    const { error } = await storage.createBucket(SETTINGS_BUCKET, { public: false });
    if (error) throw new Error(`Could not create the private store: ${error.message}`);
  }
  const { error } = await storage.from(SETTINGS_BUCKET).upload(SETTINGS_FILE, Buffer.from(JSON.stringify(sender.data)), { upsert: true, contentType: "application/json" });
  if (error) throw new Error(`Could not save the sender: ${error.message}`);
  console.log("\nSaved. OppScout can now send email. Nothing secret was written to your project folder.");
}

main().catch((error: unknown) => { console.error(`\n${error instanceof Error ? error.message : "Setup failed."}`); process.exitCode = 1; });
