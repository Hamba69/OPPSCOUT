import { getRepository } from "@/lib/repository";
import { refreshOpportunityLifecycle } from "@/services/ingestion/freshness";

async function main(): Promise<void> {
  console.log("Freshness sweep: connecting to the database and checking every listing…");
  const result = await refreshOpportunityLifecycle(await getRepository());
  console.log(JSON.stringify(result, null, 2));
  console.log(`Done. Checked ${result.checked}, deleted ${result.deleted} expired, hid ${result.removed} not re-checked in time.`);
}

main().catch((error: unknown) => {
  console.error("Freshness sweep failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
