import { describe, expect, it } from "vitest";

import { DEMO_ORG_ID, DEMO_ORG_USER_ID, MemoryRepository } from "@/lib/repository/memory";
import { refreshOpportunityLifecycle } from "@/services/ingestion/freshness";
import { ingestManualOpportunity } from "@/services/ingestion/manual";
import { submitMemberOpportunity } from "@/services/ingestion/member-submission";

describe("ingestion quality", () => {
  it("keeps catalog listings separate from member posts with the same title", async () => {
    const repository = new MemoryRepository();
    const catalog = (await repository.listOpportunities({ organizationId: DEMO_ORG_ID }))[0];
    expect(catalog.origin).toBe("catalog");
    const submitted = await submitMemberOpportunity(repository, DEMO_ORG_USER_ID, {
      title: catalog.title,
      organizationName: "Nile Innovation",
      category: catalog.category,
      description: catalog.description,
      eligibility: catalog.eligibility,
      requiredSkills: catalog.requiredSkills,
      preferredSkills: catalog.preferredSkills,
      location: catalog.location,
      workMode: catalog.workMode,
      deadline: catalog.deadline,
      applicationMethod: catalog.applicationMethod,
      sourceUrl: catalog.sourceUrl,
      submitterContact: { name: "Amina Nakato", email: "amina@example.org", phone: "+256700000001", relationship: "work_there" },
    });
    expect(submitted.id).not.toBe(catalog.id);
    expect(submitted.origin).toBe("community");
    expect(submitted.verificationStatus).toBe("pending");
    expect((await repository.listOpportunities({ submittedBy: DEMO_ORG_USER_ID })).map((item) => item.id)).toEqual([submitted.id]);
    expect((await repository.getOpportunity(catalog.id))?.title).toBe(catalog.title);
  });

  it("merges canonical organization/title/deadline duplicates", async () => {
    const repository = new MemoryRepository();
    const input = {
      title: "Community Data Fellowship",
      organizationId: DEMO_ORG_ID,
      category: "fellowship",
      description: "A practical fellowship using local evidence to support community programmes in Uganda.",
      eligibility: { educationLevels: ["bachelors"] },
      requiredSkills: ["research"], preferredSkills: [], location: "Kampala", workMode: "hybrid" as const,
      deadline: new Date(Date.now() + 30 * 86_400_000), applicationMethod: "Apply on the official page",
      sourceUrl: "https://example.org/community-data", verificationStatus: "pending" as const, source: "org_submitted" as const, status: "open" as const,
    };
    const first = await ingestManualOpportunity(repository, input);
    const second = await ingestManualOpportunity(repository, { ...input, title: "Community Data Fellowship!" });
    expect(second.id).toBe(first.id);
    expect((await repository.listOpportunities({ organizationId: DEMO_ORG_ID })).filter((item) => item.id === first.id)).toHaveLength(1);
  });

  it("deletes deadline-passed listings from the database", async () => {
    const repository = new MemoryRepository();
    const opportunities = await repository.listOpportunities();
    const expiredIds = opportunities.filter((item) => item.deadline).map((item) => item.id);
    const afterLatestDeadline = new Date(Math.max(...opportunities.map((item) => item.deadline?.getTime() ?? Number.NEGATIVE_INFINITY)) + 1);
    const result = await refreshOpportunityLifecycle(repository, afterLatestDeadline);
    expect(result.expired).toBeGreaterThan(0);
    expect(result.deleted).toBe(expiredIds.length);
    for (const id of expiredIds) expect(await repository.getOpportunity(id)).toBeFalsy();
    expect(await repository.listOpportunities({ statuses: ["open", "closing_soon"] })).toHaveLength(0);
    expect(await repository.listReviewQueue()).toHaveLength(0);
  });

  it("removes stale listings and does not change them again on later sweeps", async () => {
    const repository = new MemoryRepository();
    const opportunity = (await repository.listOpportunities())[0];
    await repository.updateOpportunity(opportunity.id, {
      deadline: new Date(Date.now() + 60 * 86_400_000),
      checkedAt: new Date(Date.now() - 31 * 86_400_000),
    });

    const first = await refreshOpportunityLifecycle(repository);
    const second = await refreshOpportunityLifecycle(repository);

    expect(first.stale).toBeGreaterThan(0);
    expect(first.removed).toBeGreaterThan(0);
    expect(second.changed).toBe(0);
    expect((await repository.getOpportunity(opportunity.id))?.status).toBe("removed");
  });

  it("also deletes expired listings that an earlier sweep only hid", async () => {
    const repository = new MemoryRepository();
    const opportunity = (await repository.listOpportunities())[0];
    await repository.updateOpportunity(opportunity.id, { status: "removed", deadline: new Date(Date.now() - 86_400_000) });

    const result = await refreshOpportunityLifecycle(repository);

    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(await repository.getOpportunity(opportunity.id)).toBeFalsy();
  });
});
