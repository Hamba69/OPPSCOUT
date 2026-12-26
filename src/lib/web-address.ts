/** A web address as people type it ("github.com/me", "http://site.org") in the https:// form the app stores. */
export function withHttps(value: string): string {
  const address = value.trim();
  if (!address) return "";
  if (/^http:\/\//i.test(address)) return address.replace(/^http:/i, "https:");
  return /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`;
}

/** A GitHub profile from a full address, "github.com/me" or just the username. */
export function githubAddress(value: string): string {
  const address = value.trim().replace(/^@/, "");
  if (!address) return "";
  if (/^[A-Za-z0-9-]+$/.test(address)) return `https://github.com/${address}`;
  return withHttps(address).replace(/^https:\/\/www\.github\.com/i, "https://github.com");
}
