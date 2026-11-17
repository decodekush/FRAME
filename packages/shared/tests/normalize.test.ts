import { describe, expect, it } from "vitest";
import {
  matchesSearchTokens,
  normalizeSearchQuery,
  normalizeTitle,
  scoreSearchMatch,
  tokenizeQuery,
} from "../src/normalize.js";

describe("normalize & search ranking", () => {
  it("folds diacritics and punctuation into clean lowercase search text", () => {
    expect(normalizeTitle("Amélie")).toBe("amelie");
    expect(normalizeTitle("WALL·E")).toBe("wall e");
    expect(normalizeTitle("Spider-Man: Across the Spider-Verse")).toBe(
      "spider man across the spider verse",
    );
    expect(normalizeSearchQuery("   The   Dark\tKnight  ")).toBe("the dark knight");
  });

  it("ranks exact matches above prefix matches above substring matches", () => {
    const query = "dune";
    const tokens = tokenizeQuery(query);
    const exact = scoreSearchMatch("dune", query, tokens, 500);
    const prefix = scoreSearchMatch("dune part two", query, tokens, 900);
    const wordBoundary = scoreSearchMatch("the dune chronicles", query, tokens, 900);
    const substring = scoreSearchMatch("medune", query, tokens, 900);

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(wordBoundary);
    expect(wordBoundary).toBeGreaterThan(substring);
  });

  it("matches multi-word token queries regardless of extra words", () => {
    const tokens = tokenizeQuery("dark knight");
    expect(matchesSearchTokens("the dark knight rises", tokens)).toBe(true);
    expect(matchesSearchTokens("knight of cups", tokens)).toBe(false);
  });
});
