/**
 * Start the catalogue again: permanently deletes listings. Dry run by default.
 *
 *   npm run catalogue:reset                                        # shows what would go, deletes nothing
 *   npm run catalogue:reset -- --all                               # the same, counting every listing
 *   npm run catalogue:reset -- --all --apply --confirm DELETE-ALL  # backs up, then deletes every listing
 *
 * Without --all, listings that members posted (add --include-member-posts) and listings checked in the last
 * 12 hours are kept, so a batch staged today survives.
 *
 * Deleting a listing also deletes people's saves and match scores for it (database cascade) and any publisher
 * shortlist entries. Event logs and notifications keep their history without the link. People's accounts,
 * profiles, feedback and organisations are not touched. A full copy of everything deleted is written to
 * backups/ first (kept out of Git: it can hold posters' contact details).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { fetchAll, getClient, parseArgs, type Row } from "./lib";

const { flags } = parseArgs(process.argv.slice(2));
const LINKED = ["SavedOpportunity", "MatchResult", "SeekerPipelineEntry"] as const;

async function main(): Promise<void> {
  const apply = flags.has("apply");
  const all = flags.has("all");
  const includeMemberPosts = all || flags.has("include-member-posts");
  const client = getClient();
  const rows = await fetchAll(client, "Opportunity");
  const keepAfter = Date.now() - 12 * 3_600_000;
  const recent = all ? [] : rows.filter((row) => Date.parse(String(row.checkedAt)) > keepAfter);
  const old = rows.filter((row) => !recent.includes(row));
  // Seeded listings are "catalog"; everything else was posted by a member or an old publisher account.
  const memberPosts = old.filter((row) => row.origin !== "catalog");
  const targets = includeMemberPosts ? old : old.filter((row) => row.origin === "catalog");
  const ids = targets.map((row) => String(row.id));
  const wanted = new Set(ids);

  const linked: Record<string, Row[]> = {};
  for (const table of LINKED) linked[table] = (await fetchAll(client, table)).filter((row) => wanted.has(String(row.opportunityId)));

  console.log(`Database:                                 ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host}`);
  console.log(`Listings in the database:                 ${rows.length}`);
  if (!all) console.log(`  kept (checked in the last 12 hours):    ${recent.length}`);
  console.log(`  seeded by you:                          ${old.length - memberPosts.length}`);
  console.log(`  posted by members or publishers:        ${memberPosts.length}${includeMemberPosts ? "" : "  (kept; add --include-member-posts to delete them too)"}`);
  console.log(`Will delete:                              ${ids.length} listings`);
  console.log(`  and with them ${linked.SavedOpportunity!.length} saves, ${linked.MatchResult!.length} match scores and ${linked.SeekerPipelineEntry!.length} shortlist entries.`);
  if (!apply) { console.log("\nDry run: nothing was deleted."); return; }
  if (!ids.length) { console.log("\nNothing to delete."); return; }
  if (all && flags.get("confirm") !== "DELETE-ALL") throw new Error("Nothing was deleted. To delete every listing, add: --confirm DELETE-ALL");

  mkdirSync("backups", { recursive: true });
  const file = join("backups", `catalogue-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify({ Opportunity: targets, ...linked }, null, 1), { mode: 0o600 });
  const copied = (JSON.parse(readFileSync(file, "utf8")) as { Opportunity: Row[] }).Opportunity.length;
  if (copied !== ids.length) throw new Error("Nothing was deleted: the backup is incomplete.");
  console.log(`\nBackup saved: ${file}`);

  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    const shortlist = await client.from("SeekerPipelineEntry").delete().in("opportunityId", batch);
    if (shortlist.error) throw new Error(`Stopped after ${i} listings: ${shortlist.error.message}`);
    const { error } = await client.from("Opportunity").delete().in("id", batch);
    if (error) throw new Error(`Stopped after ${i} listings: ${error.message}`);
  }

  const left = await fetchAll(client, "Opportunity");
  const missed = left.filter((row) => wanted.has(String(row.id))).length;
  if (missed) throw new Error(`${missed} listings are still there. Run it again.`);
  console.log(`Deleted ${ids.length} listings. Listings in the database now: ${left.length}.`);
}

main().catch((error: unknown) => { console.error("Reset failed:", error instanceof Error ? error.message : error); process.exit(1); });
