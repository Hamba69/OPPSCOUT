/**
 * Start the catalogue again: permanently deletes existing listings. Dry run by default.
 *
 *   npx tsx scripts/pipeline/reset-catalogue.ts                              # shows what would go
 *   npx tsx scripts/pipeline/reset-catalogue.ts --apply                      # deletes catalogue listings
 *   npx tsx scripts/pipeline/reset-catalogue.ts --apply --include-member-posts   # also deletes listings people posted
 *
 * Deleting a listing also deletes users' saves and match scores for it (database cascade); event logs keep
 * their rows without the link. Listings checked in the last 12 hours are kept, so a batch staged today survives.
 * Organisations are not touched.
 */
import { fetchAll, getClient, parseArgs } from "./lib";

const { flags } = parseArgs(process.argv.slice(2));

async function main(): Promise<void> {
  const apply = flags.has("apply");
  const includeMemberPosts = flags.has("include-member-posts");
  const client = getClient();
  const rows = await fetchAll(client, "Opportunity");
  const keepAfter = Date.now() - 12 * 3_600_000;
  const recent = rows.filter((r) => Date.parse(String(r.checkedAt)) > keepAfter);
  const old = rows.filter((r) => !recent.includes(r));
  const memberPosts = old.filter((r) => r.origin === "organization");
  const catalogue = old.filter((r) => r.origin !== "organization");
  const targets = includeMemberPosts ? old : catalogue;
  const ids = targets.map((r) => String(r.id));

  const count = async (table: string): Promise<number> => {
    let total = 0;
    for (let i = 0; i < ids.length; i += 200) {
      const { count: n, error } = await client.from(table).select("id", { count: "exact", head: true }).in("opportunityId", ids.slice(i, i + 200));
      if (error) throw new Error(`Could not count ${table}: ${error.message}`);
      total += n ?? 0;
    }
    return total;
  };
  const [saves, matches] = await Promise.all([count("SavedOpportunity"), count("MatchResult")]);

  console.log(`Listings in the database:                 ${rows.length}`);
  console.log(`  kept (checked in the last 12 hours):    ${recent.length}`);
  console.log(`  catalogue listings (seeded by you):     ${catalogue.length}`);
  console.log(`  posted by members/publishers:           ${memberPosts.length}${includeMemberPosts ? "" : "  (kept; add --include-member-posts to delete them too)"}`);
  console.log(`Will delete:                              ${ids.length} listings`);
  console.log(`  which also removes ${saves} user saves and ${matches} match scores.`);
  if (!apply) { console.log("\nDry run: nothing was deleted. Add --apply to delete."); return; }

  let deleted = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await client.from("Opportunity").delete().in("id", ids.slice(i, i + 100));
    if (error) throw new Error(`Delete failed after ${deleted}: ${error.message}`);
    deleted += Math.min(100, ids.length - i);
  }
  console.log(`\nDeleted ${deleted} listings. The catalogue now has ${rows.length - deleted}.`);
}

main().catch((error: unknown) => { console.error("Reset failed:", error instanceof Error ? error.message : error); process.exit(1); });
