/** Validate before WHATWG URL parsing can strip tabs/newlines into a network-path redirect. */
export function localRedirectPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    return new URL(value, "https://redirect.invalid").origin === "https://redirect.invalid" ? value : null;
  } catch { return null; }
}
