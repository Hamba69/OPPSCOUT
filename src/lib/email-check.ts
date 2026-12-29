/**
 * Checks on an email address before an account is made with it. These catch mistakes and made-up addresses; only
 * the emailed confirmation link can prove that the address belongs to the person typing it.
 */

/** Providers people use most, and the ones a mistyped address was probably meant for. */
const COMMON = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"];
/** Real providers that are one letter away from a common one, so they must not be "corrected". */
const REAL_LOOKALIKES = new Set(["ymail.com", "mail.com", "email.com", "googlemail.com", "yahoo.co.uk", "hotmail.co.uk"]);
/** Reserved or stand-in domains: nobody receives email there. */
const PLACEHOLDER = new Set(["example.com", "example.org", "example.net", "test.com", "domain.com", "yourdomain.com", "none.com", "noemail.com", "fake.com"]);
/** Throwaway inboxes, also matched against the servers that receive a domain's email. */
const DISPOSABLE = [
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "sharklasers.com", "grr.la",
  "10minutemail.com", "10minutemail.net", "temp-mail.org", "temp-mail.io", "tempmail.com", "tempmail.net", "tempmailo.com", "tempail.com",
  "yopmail.com", "yopmail.fr", "yopmail.net", "trashmail.com", "trashmail.de", "throwawaymail.com", "getnada.com", "nada.email",
  "dispostable.com", "maildrop.cc", "mailnesia.com", "mintemail.com", "mohmal.com", "fakeinbox.com", "emailondeck.com", "moakt.com",
  "burnermail.io", "spamgourmet.com", "mytemp.email", "tempr.email", "discard.email", "mailcatch.com", "inboxkitten.com", "1secmail.com",
];

export const EMAIL_MESSAGES = {
  format: "Enter a full email address, like name@gmail.com.",
  gmail: "That is not a possible Gmail address. The part before @gmail.com has 6 to 30 letters, numbers or dots.",
  placeholder: "Use your own email address. We need it to reach you and to help you back into your account.",
  disposable: "Temporary email addresses can't be used. Please use your own email address.",
  noDomain: (domain: string): string => `We can't find “${domain}”. Check the part after the @.`,
  noMail: (domain: string): string => `“${domain}” can't receive email. Check the part after the @.`,
} as const;

export function emailDomain(email: string): string {
  return email.trim().toLowerCase().split("@").pop() ?? "";
}

/** True for a throwaway provider or any address under it. */
export function isDisposableHost(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, "");
  return DISPOSABLE.some((domain) => name === domain || name.endsWith(`.${domain}`));
}

/** What is wrong with the address as typed, or null. Needs no network. */
export function emailProblem(email: string): string | null {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf("@");
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (at < 1 || value.length > 254 || local.length > 64) return EMAIL_MESSAGES.format;
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local)) return EMAIL_MESSAGES.format;
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(domain)) return EMAIL_MESSAGES.format;
  if (PLACEHOLDER.has(domain) || /\.(test|example|invalid|localhost|local)$/.test(domain)) return EMAIL_MESSAGES.placeholder;
  if (isDisposableHost(domain)) return EMAIL_MESSAGES.disposable;
  // Gmail's own rules for a username; anything after a "+" is a label the person added.
  if (domain === "gmail.com" && !/^[a-z0-9]{6,30}$/.test(local.split("+")[0]!.replace(/\./g, ""))) return EMAIL_MESSAGES.gmail;
  return null;
}

/** True when one letter was added, missed, changed or swapped with its neighbour. */
function oneSlip(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  const restA = a.slice(start), restB = b.slice(start);
  if (a.length > b.length) return restA.slice(1) === restB;
  if (a.length < b.length) return restA === restB.slice(1);
  return restA.slice(1) === restB.slice(1) || (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
}

/** The address the person probably meant ("amina@gmial.com" -> "amina@gmail.com"), or null. */
export function emailSuggestion(email: string): string | null {
  const value = email.trim();
  const domain = emailDomain(value);
  if (COMMON.includes(domain) || REAL_LOOKALIKES.has(domain)) return null;
  const meant = COMMON.find((name) => oneSlip(domain, name) || domain === name.replace(".com", ".con") || domain === `${name}.com`);
  return meant ? `${value.slice(0, value.lastIndexOf("@"))}@${meant}` : null;
}
