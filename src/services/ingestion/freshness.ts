import { INGESTION_RULES } from "@/config/ingestion-rules";
import type { Opportunity } from "@/core/entities/domain";
import type { Repository } from "@/lib/repository/types";

export interface FreshnessRun {
  checked: number;
  changed: number;
  /** Listings whose deadline had passed. They are deleted from the database, not just hidden. */
  expired: number;
  deleted: number;
  /** Listings that went too long without a re-check. They are hidden (status "removed") so they can be re-confirmed. */
  stale: number;
  removed: number;
}

/**
 * Nightly catalogue sweep.
 * - Deadline passed: the listing is deleted outright, including listings already marked "removed".
 *   Deleting also removes users' saves and match results for it (cascade), and clears it from event logs.
 * - Not re-checked in time (deadline still ahead): hidden with status "removed" until someone re-confirms it.
 */
export async function refreshOpportunityLifecycle(repository: Repository, now = new Date()): Promise<FreshnessRun> {
  const opportunities = await repository.listOpportunities();
  const result: FreshnessRun = { checked: opportunities.length, changed: 0, expired: 0, deleted: 0, stale: 0, removed: 0 };
  for (const opportunity of opportunities) {
    if (opportunity.deadline && opportunity.deadline <= now) {
      await repository.deleteOpportunity(opportunity.id);
      result.expired += 1;
      result.deleted += 1;
      result.changed += 1;
      continue;
    }
    if (opportunity.status === "removed") continue;
    let status: Opportunity["status"] = opportunity.status;
    if (opportunity.status !== "closed") {
      const staleDays = opportunity.source === "scraped" ? INGESTION_RULES.scrapedStaleAfterDays : INGESTION_RULES.organizationStaleAfterDays;
      if (now.getTime() - opportunity.checkedAt.getTime() > staleDays * 86_400_000) {
        status = "removed";
        result.stale += 1;
        result.removed += 1;
      }
    }
    if (status !== opportunity.status) {
      await repository.updateOpportunity(opportunity.id, { status });
      result.changed += 1;
    }
  }
  return result;
}
