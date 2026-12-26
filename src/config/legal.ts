/**
 * Facts the Privacy Policy and Terms depend on. Fill these in on Vercel before launch:
 * - NEXT_PUBLIC_LEGAL_ENTITY: the registered name of whoever runs OppScout (company, NGO or person).
 * - NEXT_PUBLIC_PRIVACY_EMAIL: where people send data requests and questions. Optional: replaces the address below.
 * - NEXT_PUBLIC_POSTAL_ADDRESS: a physical or postal address in Uganda.
 * Without the name and address the pages still render, using "OppScout" and leaving the address out.
 */
export const LEGAL = {
  entity: process.env.NEXT_PUBLIC_LEGAL_ENTITY?.trim() || "OppScout",
  privacyEmail: process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || "twezimbetechnologies@gmail.com",
  postalAddress: process.env.NEXT_PUBLIC_POSTAL_ADDRESS?.trim() || null,
  /** Change this when the text changes; sign-up records which version a person agreed to. */
  termsVersion: "2026-11-24",
  privacyVersion: "2026-11-27",
} as const;
