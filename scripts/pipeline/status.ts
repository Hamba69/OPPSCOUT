/**
 * Read-only catalogue snapshot: how many listings seekers can see right now, and why the rest are hidden.
 *
 *   npx tsx scripts/pipeline/status.ts
 */
import { visibilityFailures } from "../../src/services/trust/user-publication-policy";
import { getClient, loadCatalogue } from "./lib";

async function main(): Promise<void> {
  const now = new Date();
  const { opportunities } = await loadCatalogue(getClient());
  const open = (o: (typeof opportunities)[number]) => (o.deadlineType ?? "fixed") === "rolling" || (o.deadline !== null && o.deadline > now);
  const visible = opportunities.filter((o) => visibilityFailures(o, now).length === 0);
  const hiddenStillOpen = opportunities.filter((o) => o.status === "removed" && o.verificationStatus !== "flagged" && open(o));
  const pending = opportunities.filter((o) => o.verificationStatus === "pending" && o.status !== "removed" && open(o));
  const rejected = opportunities.filter((o) => o.verificationStatus === "flagged");
  const byCategory = new Map<string, number>();
  for (const o of visible) byCategory.set(o.category, (byCategory.get(o.category) ?? 0) + 1);
  const reasons = new Map<string, number>();
  for (const o of opportunities) for (const r of visibilityFailures(o, now)) { const k = r.replace(/: .*/, ""); reasons.set(k, (reasons.get(k) ?? 0) + 1); }

  console.log(`Total listings in the database:          ${opportunities.length}`);
  console.log(`Visible to seekers right now:            ${visible.length}`);
  console.log(`  by type: ${[...byCategory].map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`);
  console.log(`Hidden, not re-checked, but still open:  ${hiddenStillOpen.length}`);
  console.log(`Waiting for approval, still open:        ${pending.length}`);
  console.log(`Rejected in review:                      ${rejected.length}`);
  console.log(`\nWhy listings are hidden (a listing can have several reasons):`);
  for (const [k, v] of [...reasons].sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(4)}  ${k}`);
}

main().catch((error: unknown) => { console.error("Status check failed:", error instanceof Error ? error.message : error); process.exit(1); });
