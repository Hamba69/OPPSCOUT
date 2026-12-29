import "server-only";

import { resolve4, resolve6, resolveMx } from "node:dns/promises";

import { EMAIL_MESSAGES, isDisposableHost } from "@/lib/email-check";

const TIMEOUT_MS = 3_000;
type Lookup = { resolveMx: typeof resolveMx; resolve4: (host: string) => Promise<string[]>; resolve6: (host: string) => Promise<string[]> };

const code = (error: unknown): string => (error as { code?: string } | null)?.code ?? "";
const missing = (error: unknown): boolean => code(error) === "ENOTFOUND" || code(error) === "ENODATA";

/**
 * Asks the internet's address book (DNS) whether a domain exists and takes email. Returns what is wrong, or null.
 * When the lookup itself fails or is slow, the address is let through: our problem must not block a real person.
 */
export async function emailDomainProblem(domain: string, dns: Lookup = { resolveMx, resolve4, resolve6 }): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), TIMEOUT_MS); });
  try {
    return await Promise.race([check(domain, dns), slow]);
  } finally {
    clearTimeout(timer);
  }
}

async function check(domain: string, dns: Lookup): Promise<string | null> {
  try {
    const servers = await dns.resolveMx(domain);
    if (servers.some((server) => isDisposableHost(server.exchange))) return EMAIL_MESSAGES.disposable;
    // A single empty server name is how a domain says it takes no email.
    if (servers.length) return servers.some((server) => server.exchange && server.exchange !== ".") ? null : EMAIL_MESSAGES.noMail(domain);
  } catch (error) {
    if (code(error) === "ENOTFOUND") return EMAIL_MESSAGES.noDomain(domain);
    if (!missing(error)) return null;
  }
  // No mail servers listed: email then goes to the domain's own address, if it has one.
  const [v4, v6] = await Promise.allSettled([dns.resolve4(domain), dns.resolve6(domain)]);
  if ([v4, v6].some((result) => result.status === "fulfilled" && result.value.length > 0)) return null;
  if ([v4, v6].some((result) => result.status === "rejected" && !missing(result.reason))) return null;
  return EMAIL_MESSAGES.noMail(domain);
}
