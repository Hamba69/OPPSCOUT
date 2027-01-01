import { EMAIL_CONFIRMATION_ON } from "@/config/email-confirmation";

/** Where people who have not confirmed their email address are sent before using OppScout. */
export const CONFIRM_EMAIL_PATH = "/confirm-email";

interface AccountUser { email?: string; app_metadata?: Record<string, unknown> }

/**
 * True once the person has typed the code emailed to their current address. The address is kept in app_metadata,
 * which only our server can change, and it must match, so a changed email has to be confirmed again.
 */
export function hasConfirmedEmail(user: AccountUser | null | undefined): boolean {
  if (!EMAIL_CONFIRMATION_ON || user?.app_metadata?.role === "admin") return true;
  return Boolean(user?.email) && user?.app_metadata?.confirmedEmail === user?.email?.toLowerCase();
}
