import { apiHandler, success } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { getRepository } from "@/lib/repository";
import { listOwnListings } from "@/services/ingestion/member-submission";
import { closingThisWeek, needsChanges } from "@/services/profile/menu-counts";

/** The number beside a menu option: saved opportunities closing this week, or, with ?side=publisher, posts to edit. */
export async function GET(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const auth = await requireAuth(request);
    const repository = await getRepository();
    if (new URL(request.url).searchParams.get("side") === "publisher") {
      return success({ count: needsChanges(await listOwnListings(repository, auth)) });
    }
    const saved = await repository.listSaved(auth.userId);
    const ids = saved.filter((item) => item.status === "saved").map((item) => item.opportunityId);
    return success({ count: ids.length ? closingThisWeek(await repository.listOpportunities({ opportunityIds: ids })) : 0 });
  });
}
