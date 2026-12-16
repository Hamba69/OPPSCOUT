import { NotFoundError } from "@/core/errors/app-error";
import { requireAdminPortalApi, requireSameOrigin } from "@/lib/admin-portal";
import { apiHandler, noContent } from "@/lib/api";
import { getRepository, isMemoryDataMode } from "@/lib/repository";
import { createServiceRoleClient } from "@/lib/supabase/admin";

type Context = { params: Promise<{ id: string }> };

/**
 * Admin > Review: deletes a listing from the database for good. Matches and saves go with it (database cascade);
 * notifications and event logs keep their history without the link. Publisher pipeline rows have no foreign key,
 * so they are removed here. To take a listing down but keep its record, withdraw it instead.
 */
export async function DELETE(request: Request, context: Context): Promise<Response> {
  return apiHandler(request, async () => {
    requireAdminPortalApi(request);
    requireSameOrigin(request);
    const { id } = await context.params;
    const repository = await getRepository();
    const current = await repository.getOpportunity(id);
    if (!current) throw new NotFoundError("Opportunity");
    if (!isMemoryDataMode()) {
      const { error } = await createServiceRoleClient().from("SeekerPipelineEntry").delete().eq("opportunityId", id);
      if (error) throw new Error(`Could not remove pipeline entries: ${error.message}`);
    }
    await repository.deleteOpportunity(id);
    console.info("Admin deleted opportunity.", { id, title: current.title });
    return noContent();
  });
}
