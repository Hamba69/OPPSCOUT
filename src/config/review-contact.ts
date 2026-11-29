/**
 * How publishers reach the review team.
 * PLACEHOLDERS: replace these with the real inbox and numbers once they exist.
 * The ".example" domain and the zero-filled numbers are reserved, so nothing reaches a real person by mistake.
 */
export const REVIEW_CONTACT = {
  email: "reviewers@oppscout.example",
  phone: "+256 700 000 000",
  whatsapp: "+256 700 000 000",
  hours: "Monday to Friday, 9am to 5pm (EAT)",
} as const;

/** Digits only, for tel: and wa.me links. */
export const contactDigits = (value: string): string => value.replace(/\D/g, "");
