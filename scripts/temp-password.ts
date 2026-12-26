/**
 * Lets someone back in when the password email does not arrive:
 *
 *   npm run admin:temp-password -- person@example.com
 *
 * Only do this after they have written to you FROM that same address; otherwise you could hand their account to someone
 * else. Reply to that address with the password shown and ask them to change it in Settings. Their old one stops working.
 */
import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

/** Four groups without look-alike characters, meeting the app's password rules. */
export function temporaryPassword(): string {
  const pick = (letters: string, length: number): string => Array.from({ length }, () => letters[randomInt(letters.length)]).join("");
  return [pick("ABCDEFGHJKMNPQRSTUVWXYZ", 4), pick("abcdefghjkmnpqrstuvwxyz", 4), pick("23456789", 4), pick("abcdefghjkmnpqrstuvwxyz", 4)].join("-");
}

export async function setTemporaryPassword(args: string[]): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  const email = args[0]?.trim().toLowerCase();
  if (args.length !== 1 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Usage: npm run admin:temp-password -- <email>");
  const { auth } = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  for (let page = 1; ; page += 1) {
    const { data, error } = await auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Could not look up the account. Check your connection and the service role key.");
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user) {
      if (user.app_metadata.role === "admin") throw new Error("That is an admin account. Nothing was changed.");
      const password = temporaryPassword();
      const { error: updateError } = await auth.admin.updateUserById(user.id, { password });
      if (updateError) throw new Error("The password could not be changed.");
      return `Temporary password for ${email}: ${password}\nSend it only to that address, and ask them to change it in Settings.`;
    }
    if (data.users.length < 1000) throw new Error(`No account uses ${email}.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  void setTemporaryPassword(process.argv.slice(2)).then(console.log).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "It did not work.");
    process.exitCode = 1;
  });
}
