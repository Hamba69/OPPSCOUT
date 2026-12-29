/**
 * Source tiers decide how much a place we found a listing may be trusted.
 *
 *  A  Official: the funder, employer, university or institution's own page. May be published.
 *  B  Aggregator or job board. Useful for discovery only; a listing found here must be traced
 *     to its official page, and that page (Tier A) becomes the record's source.
 *  C  Social media, forwards, blogs. A lead at best; never a source.
 *
 * What matters is the tier of the page the record was VERIFIED against (`sourceUrl`), not where
 * the lead came from. Leads are kept for provenance only.
 */
export type SourceTier = "A" | "B" | "C";
export type TierBasis = "known-official-suffix" | "declared-official-domain" | "employer-ats-board" | null;

export interface SourceClassification {
  tier: SourceTier;
  host: string | null;
  basis: TierBasis;
  /** True when the URL is a site root or bare section, not a page about one listing. */
  homepageOnly: boolean;
  reason: string;
}

const SOCIAL_HOSTS = [
  "facebook.com", "fb.com", "instagram.com", "x.com", "twitter.com", "t.me", "telegram.me", "whatsapp.com",
  "wa.me", "tiktok.com", "youtube.com", "youtu.be", "medium.com", "blogspot.com", "wordpress.com",
  "substack.com", "reddit.com", "pinterest.com",
];

const AGGREGATOR_HOSTS = [
  "linkedin.com", "indeed.com", "glassdoor.com", "brightermonday.co.ug", "brightermonday.com",
  "jobwebuganda.com", "ugandajobline.com", "fuzu.com", "myjobmag.com", "jobinrwanda.com", "reliefweb.int",
  "opportunitydesk.org", "opportunitiesforafricans.com", "scholarshipdb.net", "scholars4dev.com",
  "afterschoolafrica.com", "scholarshipsads.com", "youthop.com", "devex.com", "impactpool.org", "unjobs.org",
  // Uganda boards and listing sites added November 2026 (see src/config/discovery-sources.ts).
  "greatugandajobs.com", "peakprojobs.com", "p2p.windleuganda.org", "startupmaphub.com", "skillsforyouths.org",
];

/**
 * Hiring systems employers use to host their own job boards. The host alone proves nothing (anyone can
 * open a board), so a page here counts as official only when the URL names the organisation.
 */
const ATS_HOSTS = [
  "greenhouse.io", "lever.co", "workable.com", "ashbyhq.com", "smartrecruiters.com", "myworkdayjobs.com", "icims.com",
  "bamboohr.com", "recruitee.com", "breezy.hr", "teamtailor.com", "pinpointhq.com", "jobvite.com", "taleo.net",
  "applytojob.com",
];
/**
 * Employer job boards on hiring systems whose web address does not carry the employer's name (Oracle Cloud
 * tenants such as eoin.fa.em3.oraclecloud.com). Each entry was checked by hand: the board is branded as that
 * employer and its own careers page links to it. A board counts only for the official domain it belongs to.
 */
export const KNOWN_EMPLOYER_BOARDS: Record<string, string> = {
  "eoin.fa.em3.oraclecloud.com": "kcbgroup.com", // KCB Group Careers (KCB Bank Uganda)
  "erey.fa.em3.oraclecloud.com": "airtel.africa", // Airtel Africa Careers (Airtel Uganda)
  "fa-emqf-saasfaprod1.fa.ocs.oraclecloud.com": "ecobank.com", // Ecobank careers
  "hcri.fa.em2.oraclecloud.com": "savethechildren.net", // Save the Children careers
  "ejwl.fa.us2.oraclecloud.com": "marriott.com", // Careers at Marriott (Kampala hotel roles)
  "acareerbyagl.talent-soft.com": "aglgroup.com", // AGL (Africa Global Logistics) careers
  "msh.wd503.myworkdayjobs.com": "msh.org", // Management Sciences for Health careers
  "finca.zohorecruit.com": "finca.ug", // FINCA Uganda careers (linked from job pages on finca.ug)
};
/**
 * The same, for hosts shared by many employers: only addresses under this exact path belong to the employer.
 * Each was checked by hand on 2026-12-29: the employer's own careers page links or forwards to the board.
 */
const KNOWN_EMPLOYER_BOARD_PATHS: { host: string; path: RegExp; domain: string }[] = [
  { host: "jobs.dayforcehcm.com", path: /^\/(en-US\/)?aahunger\//i, domain: "actionagainsthunger.org" }, // Action Against Hunger
  { host: "wd3.myworkdaysite.com", path: /^\/(en-US\/)?recruiting\/wfp\//i, domain: "wfp.org" }, // World Food Programme
];

function isKnownEmployerBoard(url: string, host: string, declared: string): boolean {
  const owner = KNOWN_EMPLOYER_BOARDS[host];
  if (owner !== undefined) return hostMatches(owner, declared);
  const { pathname } = new URL(url);
  return KNOWN_EMPLOYER_BOARD_PATHS.some((board) => board.host === host && board.path.test(pathname) && hostMatches(board.domain, declared));
}
const GENERIC_NAME_WORDS = new Set(["the", "and", "for", "foundation", "international", "organisation", "organization", "africa", "african", "uganda", "united", "global", "fund", "trust", "programme", "program", "commission", "secretariat", "centre", "center", "institute", "university"]);

const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** True when the URL's host or path carries the organisation's name (full name, or its first distinctive word). */
export function urlNamesOrganization(url: string, organizationName: string): boolean {
  let haystack: string;
  try {
    const parsed = new URL(url);
    haystack = compact(`${parsed.hostname}${parsed.pathname}`);
  } catch {
    return false;
  }
  if (compact(organizationName).length >= 4 && haystack.includes(compact(organizationName))) return true;
  const word = organizationName.toLowerCase().split(/[^a-z0-9]+/).find((part) => part.length >= 4 && !GENERIC_NAME_WORDS.has(part));
  return word !== undefined && haystack.includes(word);
}

/** Hosts whose registry restricts who can hold them, so a match is trusted without a declared domain. */
const KNOWN_OFFICIAL_SUFFIXES = [".gov", ".go.ug", ".gov.ug", ".ac.ug", ".edu", ".ac.uk", ".gov.uk", ".edu.au", ".int", ".un.org"];

export function hostOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.hostname.toLowerCase().replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

export function hostMatches(host: string, domain: string): boolean {
  const target = domain.toLowerCase().replace(/^www\./, "");
  return host === target || host.endsWith(`.${target}`);
}

const matchesAny = (host: string, domains: readonly string[]) => domains.some((domain) => hostMatches(host, domain));
const hasOfficialSuffix = (host: string) => KNOWN_OFFICIAL_SUFFIXES.some((suffix) => host.endsWith(suffix) || host === suffix.slice(1));

function isHomepageOnly(url: string): boolean {
  try {
    const { pathname, search, hash } = new URL(url);
    const segments = pathname.split("/").filter(Boolean);
    return segments.length === 0 && !search && !hash;
  } catch {
    return false;
  }
}

export function classifySource(url: string, declaredOfficialDomain?: string | null, organizationName?: string | null): SourceClassification {
  const host = hostOf(url);
  if (!host) return { tier: "C", host: null, basis: null, homepageOnly: false, reason: "Not a public HTTPS URL." };
  const homepageOnly = isHomepageOnly(url);
  if (matchesAny(host, SOCIAL_HOSTS)) return { tier: "C", host, basis: null, homepageOnly, reason: "Social media or blog platform: a lead, never a source." };
  if (matchesAny(host, AGGREGATOR_HOSTS)) return { tier: "B", host, basis: null, homepageOnly, reason: "Aggregator or job board: trace the listing to the official page." };
  const declared = declaredOfficialDomain ? declaredOfficialDomain.toLowerCase().replace(/^www\./, "") : null;
  const declaredIsUsable = declared !== null && !matchesAny(declared, SOCIAL_HOSTS) && !matchesAny(declared, AGGREGATOR_HOSTS);
  if (declaredIsUsable && hostMatches(host, declared)) {
    return { tier: "A", host, basis: hasOfficialSuffix(host) ? "known-official-suffix" : "declared-official-domain", homepageOnly, reason: "Host matches the organisation's official domain." };
  }
  if (declaredIsUsable && isKnownEmployerBoard(url, host, declared)) {
    return { tier: "A", host, basis: "employer-ats-board", homepageOnly, reason: "Employer's own board on a hiring system (checked by hand)." };
  }
  if (matchesAny(host, ATS_HOSTS) && organizationName && urlNamesOrganization(url, organizationName)) {
    return { tier: "A", host, basis: "employer-ats-board", homepageOnly, reason: "Employer's own board on a hiring system." };
  }
  if (hasOfficialSuffix(host)) {
    return { tier: "A", host, basis: "known-official-suffix", homepageOnly, reason: "Institutional domain." };
  }
  return { tier: "B", host, basis: null, homepageOnly, reason: "Unrecognised host that does not match the organisation's official domain: treated as unverified." };
}

/** How often a published listing must be re-verified. Vacancies close faster than scholarships. */
export function recheckIntervalDays(category: string): number {
  return ["job", "internship", "consultancy"].includes(category) ? 3 : 7;
}

export function isAggregatorHost(host: string): boolean {
  return matchesAny(host, AGGREGATOR_HOSTS);
}

export function isSocialHost(host: string): boolean {
  return matchesAny(host, SOCIAL_HOSTS);
}

export function isOfficialApplicationLink(url: string, declaredOfficialDomain?: string | null, organizationName?: string | null): boolean {
  const host = hostOf(url);
  if (!host) return false;
  if (matchesAny(host, SOCIAL_HOSTS) || matchesAny(host, AGGREGATOR_HOSTS)) return false;
  const declared = declaredOfficialDomain ? declaredOfficialDomain.toLowerCase().replace(/^www\./, "") : null;
  if (declared && hostMatches(host, declared)) return true;
  if (organizationName && urlNamesOrganization(url, organizationName)) return true;
  return hasOfficialSuffix(host);
}
