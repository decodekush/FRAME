import { describe, expect, it } from "vitest";
import { normalizeTitle } from "@repo/shared";
import { CURATED_MOVIES } from "../src/data/curated-movies.js";
import { buildFullMovieCatalog, TARGET_CATALOG_SIZE } from "../src/seed.js";

describe("movie catalog seed dataset", () => {
  it("contains at least 10,500 unique (title, releaseYear) movies", () => {
    const catalog = buildFullMovieCatalog(TARGET_CATALOG_SIZE);
    expect(catalog.length).toBeGreaterThanOrEqual(10_500);

    const uniqueKeys = new Set<string>();
    for (const movie of catalog) {
      const key = `${movie.title.toLowerCase()}::${movie.releaseYear}`;
      expect(uniqueKeys.has(key)).toBe(false);
      uniqueKeys.add(key);

      expect(normalizeTitle(movie.title).length).toBeGreaterThan(0);
      expect(movie.genres.length).toBeGreaterThan(0);
      expect(movie.topCast.length).toBeGreaterThanOrEqual(2);
      expect(movie.releaseYear).toBeGreaterThanOrEqual(1930);
      expect(movie.releaseYear).toBeLessThanOrEqual(2026);
      expect(movie.criticsScore).toBeGreaterThan(0);
      expect(movie.criticsScore).toBeLessThanOrEqual(10);
      expect(movie.boxOffice).toBeGreaterThan(0);
    }
  });

  it("includes curated iconic titles with higher popularity than generated catalog entries", () => {
    const catalog = buildFullMovieCatalog(TARGET_CATALOG_SIZE);
    const interstellar = catalog.find((m) => m.title === "Interstellar");
    expect(interstellar).toBeDefined();
    expect(interstellar?.popularity).toBeGreaterThan(900);

    const bollywoodCurated = CURATED_MOVIES.filter(
      (m) => m.industry === "Bollywood",
    );
    expect(bollywoodCurated.length).toBeGreaterThanOrEqual(60);
    expect(bollywoodCurated.some((m) => m.title === "Dangal")).toBe(true);
    expect(
      bollywoodCurated.some((m) => m.title === "Dilwale Dulhania Le Jayenge"),
    ).toBe(true);
    expect(bollywoodCurated.some((m) => m.title === "3 Idiots")).toBe(true);

    const minCuratedPopularity = Math.min(
      ...CURATED_MOVIES.map((m) => m.popularity),
    );
    const maxGeneratedPopularity = Math.max(
      ...catalog.slice(CURATED_MOVIES.length).map((m) => m.popularity),
    );
    expect(minCuratedPopularity).toBeGreaterThan(maxGeneratedPopularity);
  });
});
