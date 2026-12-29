import type { Opportunity } from "@/core/entities/domain";
import { isUserVisibleOpportunity } from "@/services/trust/user-publication-policy";

const WEEK_MS = 7 * 86_400_000;

/** Listings still open that close within seven days, the ones the Saved page shows as "N days left". */
export function closingThisWeek(opportunities: Opportunity[], now = new Date()): number {
  return opportunities.filter((item) => {
    if (!item.deadline || !isUserVisibleOpportunity(item, now)) return false;
    const left = item.deadline.getTime() - now.getTime();
    return left > 0 && left <= WEEK_MS;
  }).length;
}

/** Posts a reviewer sent back, shown as "Changes requested". */
export function needsChanges(listings: Opportunity[]): number {
  return listings.filter((item) => item.verificationStatus === "flagged").length;
}
