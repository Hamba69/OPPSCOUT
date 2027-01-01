import "server-only";

import { randomInt, timingSafeEqual } from "node:crypto";

import { AppError } from "@/core/errors/app-error";
import { privacyHash } from "@/lib/privacy-hash";
import { redis } from "@/lib/redis";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { codeEmail } from "@/services/account/brevo";
import { requireEmailSender, sendAccountEmail } from "@/services/account/email-sender";

export const CODE_MINUTES = 15;
const WAIT_SECONDS = 60;
/** Wrong guesses allowed for one code, and emails allowed to one address in a day. */
const MAX_TRIES = 5;
const MAX_PER_DAY = 6;

const keys = (purpose: "confirm" | "reset", email: string): { wait: string; day: string; code: string; tries: string } => {
  const id = `email:${purpose}:${privacyHash(email.trim().toLowerCase(), "email")}`;
  return { wait: `${id}:wait`, day: `${id}:day`, code: `${id}:code`, tries: `${id}:tries` };
};
const codeHash = (email: string, code: string): string => privacyHash(`${email.trim().toLowerCase()}:${code}`, "code");

/** One email a minute and a few a day per address. False: one was sent less than a minute ago. */
async function mayEmail(key: ReturnType<typeof keys>): Promise<boolean> {
  const [first] = await redis([["SET", key.wait, "1", "EX", WAIT_SECONDS, "NX"]]);
  if (first !== "OK") return false;
  const [count] = await redis([["INCR", key.day], ["EXPIRE", key.day, 86_400, "NX"]]);
  if (Number(count) > MAX_PER_DAY) throw new AppError("We've sent several codes today already. Please try again tomorrow, or write to us for help.", 429, "TOO_MANY_CODES");
  return true;
}

/** Emails a new confirmation code. "recent" means the one sent within the last minute still stands. */
export async function sendConfirmationCode(email: string): Promise<"sent" | "recent"> {
  await requireEmailSender();
  const key = keys("confirm", email);
  if (!await mayEmail(key)) return "recent";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await redis([["SET", key.code, codeHash(email, code), "EX", CODE_MINUTES * 60], ["DEL", key.tries]]);
  try {
    await sendAccountEmail(codeEmail(email, code, "confirm", CODE_MINUTES));
  } catch (error) {
    // Nothing arrived, so let them try again straight away.
    await redis([["DEL", key.wait, key.code]]).catch(() => undefined);
    throw error;
  }
  return "sent";
}

/** Checks a code; a right one works once. Counting the try first keeps rapid guessing within the limit. */
export async function checkConfirmationCode(email: string, code: string): Promise<void> {
  const key = keys("confirm", email);
  const [tries, , stored] = await redis([["INCR", key.tries], ["EXPIRE", key.tries, CODE_MINUTES * 60], ["GET", key.code]]);
  if (typeof stored !== "string") throw new AppError("That code has expired. Ask for a new one.", 400, "CODE_EXPIRED");
  if (Number(tries) > MAX_TRIES) {
    await redis([["DEL", key.code]]);
    throw new AppError("Too many wrong codes. Ask for a new one.", 429, "CODE_TRIES");
  }
  const given = Buffer.from(codeHash(email, code)), expected = Buffer.from(stored);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new AppError("That code isn't right. Check it and try again.", 400, "CODE_WRONG");
  const [used] = await redis([["DEL", key.code]]);
  if (Number(used) !== 1) throw new AppError("That code has expired. Ask for a new one.", 400, "CODE_EXPIRED");
}

export async function accountEmail(userId: string): Promise<string> {
  const { data, error } = await createServiceRoleClient().auth.admin.getUserById(userId);
  if (error || !data.user?.email) throw new AppError("This account has no email address.", 422, "EMAIL_MISSING");
  return data.user.email.toLowerCase();
}

export async function recordConfirmedEmail(userId: string, email: string): Promise<void> {
  const { error } = await createServiceRoleClient().auth.admin.updateUserById(userId, { app_metadata: { confirmedEmail: email } });
  if (error) throw new Error(`Could not record the confirmed email: ${error.message}`);
}

/**
 * Emails a code for choosing a new password. The sign-in service makes and later checks the code; we only deliver
 * it. Silent when there is no account, so the answer does not say who has one.
 */
export async function sendPasswordCode(email: string): Promise<void> {
  await requireEmailSender();
  const key = keys("reset", email);
  if (!await mayEmail(key)) return;
  const { data, error } = await createServiceRoleClient().auth.admin.generateLink({ type: "recovery", email });
  if (error) {
    if (error.code === "user_not_found" || error.status === 404) return;
    throw new AppError("We couldn't send the email. Please try again in a few minutes.", 502, "RESET_CODE_ERROR");
  }
  try {
    await sendAccountEmail(codeEmail(email, data.properties.email_otp, "reset", null));
  } catch (failure) {
    await redis([["DEL", key.wait]]).catch(() => undefined);
    throw failure;
  }
}
