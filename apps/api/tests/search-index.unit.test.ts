import { describe, expect, it } from "vitest";
import { normalizeTitle } from "@repo/shared";
import { buildFullMovieCatalog } from "../../packages/db/src/seed.js";
import { MovieSearchIndex } from "../src/services/movieSearchIndex.js";

describe("MovieSearchIndex (10,500+ records unit & latency)", () => {
  const catalog = buildFullMovieCatalog(10_500);
  const index = new MovieSearchIndex();
  index.loadFromItems(
    catalog.map((movie, idx) => ({
      id: `mov_${idx}`,
      title: movie.title,
      normalizedTitle: normalizeTitle(movie.title),
      industry: movie.industry ?? "Hollywood",
      posterUrl: `/api/v1/movies/mov_${idx}/poster`,
      releaseYear: movie.releaseYear,
      director: movie.director,
      genres: movie.genres,
      contentRating: movie.contentRating,
      popularity: movie.popularity,
    })),
  );

  it("indexes 10,500+ records including Bollywood films and ranks exact matches first", () => {
    expect(index.catalogCount).toBeGreaterThanOrEqual(10_500);

    const res = index.search({ q: "interstellar", limit: 10 });
    expect(res.results[0]?.title).toBe("Interstellar");
    expect(res.results[0]?.posterUrl).toContain("/poster");
    expect(res.latencyMs).toBeLessThan(50);

    const bollywood = index.search({ q: "dangal", limit: 5 });
    expect(bollywood.results[0]?.title).toBe("Dangal");
    expect(bollywood.results[0]?.industry).toBe("Bollywood");

    const ddlj = index.search({ q: "dilwale", limit: 5 });
    expect(ddlj.results[0]?.title).toBe("Dilwale Dulhania Le Jayenge");

    const prefix = index.search({ q: "in", limit: 10 });
    const titles = prefix.results.map((r) => r.title);
    expect(titles).toContain("Inception");
    expect(titles).toContain("Interstellar");
  });

  it("supports multi-word token matching, diacritic folding, and year range filters", () => {
    const darkKnight = index.search({ q: "dark knight", limit: 5 });
    expect(darkKnight.results[0]?.title).toBe("The Dark Knight");

    const diacritic = index.search({ q: "amélie", limit: 5 });
    expect(diacritic.results[0]?.title).toBe("Amelie");

    const filtered = index.search({
      q: "the",
      limit: 15,
      yearFrom: 2020,
      yearTo: 2025,
    });
    expect(filtered.results.length).toBeGreaterThan(0);
    expect(
      filtered.results.every(
        (m) => m.releaseYear >= 2020 && m.releaseYear <= 2025,
      ),
    ).toBe(true);
  });

  it("achieves <50ms p95 search latency across 50 queries on 10,500+ records", () => {
    const queries = [
      "in",
      "inter",
      "interstellar",
      "the",
      "dark knight",
      "spider",
      "godfather",
      "toy story",
      "silent",
      "horizon",
      "midnight",
      "echo",
      "broken",
      "lisbon",
      "kyoto",
      "quantum",
      "dune",
      "parasite",
      "oppenheimer",
      "matrix",
      "alien",
      "spirited",
      "whiplash",
      "la la",
      "get out",
      "glass",
      "emerald",
      "parallel",
      "voyage",
      "labyrinth",
      "cascade",
      "sanctuary",
      "phantom",
      "architect",
      "vienna",
      "prague",
      "chicago",
      "seattle",
      "golden",
      "velvet",
      "crimson",
      "shadow",
      "solar",
      "lunar",
      "arctic",
      "nolan",
      "star wars",
      "lord rings",
      "back future",
      "jurassic",
    ];

    const latencies: number[] = [];
    for (const q of queries) {
      const response = index.search({ q, limit: 10 });
      latencies.push(response.latencyMs);
    }

    const sorted = [...latencies].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
    const max = sorted[sorted.length - 1] ?? 0;
    expect(p95).toBeLessThan(50);
    expect(max).toBeLessThan(50);
  });
});
