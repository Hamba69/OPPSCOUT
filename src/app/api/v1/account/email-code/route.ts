import { z } from "zod";

import { apiHandler, success } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { parseJson } from "@/lib/validation";
import { accountEmail, checkConfirmationCode, recordConfirmedEmail, sendConfirmationCode } from "@/services/account/email-codes";

const schema = z.object({ code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.") });

/** Emails the signed-in person a code for the address on their account. */
export async function POST(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const { userId } = await requireAuth(request, { allowUnconfirmed: true });
    return success({ status: await sendConfirmationCode(await accountEmail(userId)) });
  });
}

/** Checks the code and marks that address as theirs. */
export async function PUT(request: Request): Promise<Response> {
  return apiHandler(request, async () => {
    const { userId } = await requireAuth(request, { allowUnconfirmed: true });
    const { code } = await parseJson(request, schema);
    const email = await accountEmail(userId);
    await checkConfirmationCode(email, code);
    await recordConfirmedEmail(userId, email);
    return success({ confirmed: true });
  });
}
