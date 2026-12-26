const words = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter(Boolean);
const singular = (word: string): string => word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;

/**
 * In-browser search. Every word typed must be found. In the headline text (title, organisation, place) the start of
 * a word is enough, so results appear while someone is still typing. In the longer details only a whole word counts
 * (singular or plural), so "nurse" does not bring up a listing that mentions a tree nursery.
 */
export function matchesSearch(query: string, headline: string, details = ""): boolean {
  const wanted = words(query);
  if (!wanted.length) return true;
  const headlineWords = words(headline);
  const whole = new Set([...headlineWords, ...words(details)].map(singular));
  return wanted.every((word) => whole.has(singular(word)) || headlineWords.some((entry) => entry.startsWith(word)));
}
