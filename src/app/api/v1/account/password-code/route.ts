import { z } from "zod";

import { requireSameOrigin } from "@/lib/admin-portal";
import { apiHandler, success } from "@/lib/api";
import { requestIpHash } from "@/lib/privacy-hash";
import { enforceRateLimit } from "@/lib/rate-limit";
import { parseJson } from "@/lib/validation";
import { sendPasswordCode } from "@/services/account/email-codes";

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

/** Emails a code for choosing a new password. Answers the same whether or not the address has an account. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    requireSameOrigin(request);
    const { email } = await parseJson(request, schema);
    await enforceRateLimit("public", requestIpHash(request));
    await sendPasswordCode(email);
    return success({ requested: true });
  });
}
