import { z } from "zod";

import { requireSameOrigin } from "@/lib/admin-portal";
import { apiHandler, success } from "@/lib/api";
import { emailDomain, emailProblem } from "@/lib/email-check";
import { requestIpHash } from "@/lib/privacy-hash";
import { enforceRateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/validation";
import { emailDomainProblem } from "@/services/account/email-domain";

const schema = z.object({ email: z.string().max(320) });

/** Checks an address at sign-up. Says nothing about whether it already has an account, and keeps no record of it. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    requireSameOrigin(request);
    const { email } = await parseJson(request, schema);
    await enforceRateLimit("public", requestIpHash(request));
    return success({ problem: emailProblem(email) ?? await emailDomainProblem(emailDomain(email)) });
  });
}
