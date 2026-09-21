const DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const NON_ALNUM_SPACE_REGEX = /[^a-z0-9\s]/g;
const MULTI_SPACE_REGEX = /\s+/g;

export function hasControlCharacters(input: string): boolean {
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 31 || code === 127) {
      return true;
    }
  }
  return false;
}

export function replaceControlCharacters(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    out += code <= 31 || code === 127 ? " " : input[i];
  }
  return out;
}

/**
 * Normalizes a movie title into an ASCII-folded, lowercase, single-spaced form
 * suitable for deterministic prefix, token, and trigram matching.
 */
export function normalizeTitle(input: string): string {
  return replaceControlCharacters(
    input.normalize("NFKD").replace(DIACRITICS_REGEX, ""),
  )
    .toLowerCase()
    .replace(NON_ALNUM_SPACE_REGEX, " ")
    .replace(MULTI_SPACE_REGEX, " ")
    .trim();
}

/**
 * Normalizes user search input into a canonical cache key and query string.
 */
export function normalizeSearchQuery(input: string): string {
  return normalizeTitle(input);
}

/**
 * Splits a normalized search query into deduplicated non-empty tokens.
 */
export function tokenizeQuery(normalizedQuery: string): string[] {
  if (!normalizedQuery) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalizedQuery.split(" ")) {
    if (part.length > 0 && !seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

/**
 * Checks whether all query tokens appear in the normalized movie title.
 */
export function matchesSearchTokens(
  normalizedTitle: string,
  tokens: readonly string[],
): boolean {
  if (tokens.length === 0) return false;
  for (const token of tokens) {
    if (!normalizedTitle.includes(token)) {
      return false;
    }
  }
  return true;
}

/**
 * Scores a matching movie for autocomplete ranking:
 * exact title > title prefix > word-boundary prefix > substring, boosted by popularity.
 */
export function scoreSearchMatch(
  normalizedTitle: string,
  normalizedQuery: string,
  tokens: readonly string[],
  popularity = 50,
): number {
  let score = Math.min(Math.max(popularity, 0), 5000);

  if (normalizedTitle === normalizedQuery) {
    score += 100_000;
  } else if (normalizedTitle.startsWith(normalizedQuery)) {
    score += 50_000;
  } else if (normalizedTitle.includes(` ${normalizedQuery}`)) {
    score += 25_000;
  } else if (
    tokens.length > 0 &&
    tokens.every(
      (token) =>
        normalizedTitle.startsWith(token) ||
        normalizedTitle.includes(` ${token}`),
    )
  ) {
    score += 12_000;
  } else {
    score += 3_000;
  }

  // Prefer tighter title lengths among equal relevance tiers
  score -= Math.min(normalizedTitle.length, 80);
  return score;
}
