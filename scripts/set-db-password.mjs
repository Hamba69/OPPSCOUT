// Puts a new Supabase database password into DATABASE_URL and DIRECT_URL in .env.local, encoded correctly.
// The password is typed hidden and never printed.   Usage: node scripts/set-db-password.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
rl._writeToOutput = (text) => { if (text.includes("New database password")) process.stdout.write(text); };
rl.question("New database password (hidden): ", (password) => {
  rl.close();
  process.stdout.write("\n");
  if (!password) { console.error("No password entered; nothing changed."); process.exit(1); }
  const encoded = encodeURIComponent(password);
  const lines = readFileSync(".env.local", "utf8").split("\n");
  let changed = 0;
  const next = lines.map((line) => {
    const match = line.match(/^(DATABASE_URL|DIRECT_URL)=("?)([a-z]+:\/\/)([^:]+):(.*)@([^@]+\.supabase\.(?:co|com)[^"]*)("?)$/);
    if (!match) return line;
    changed += 1;
    const [, key, q1, scheme, user, , rest, q2] = match;
    return `${key}=${q1}${scheme}${user}:${encoded}@${rest}${q2}`;
  });
  if (changed !== 2) { console.error(`Expected DATABASE_URL and DIRECT_URL in .env.local, found ${changed}. Nothing changed.`); process.exit(1); }
  writeFileSync(".env.local", next.join("\n"));
  console.log("Updated DATABASE_URL and DIRECT_URL in .env.local.");
});
