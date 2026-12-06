import { describe, expect, it } from "vitest";
import { LRUCache, MovieSearchCache } from "../src/lru-cache.js";
import type { MovieSearchItem } from "../src/types.js";

function makeMovie(id: string, title: string, popularity = 100): MovieSearchItem {
  return {
    id,
    title,
    normalizedTitle: title.toLowerCase(),
    industry: "Hollywood",
    posterUrl: `/api/v1/movies/${id}/poster`,
    releaseYear: 2014,
    director: "Director",
    genres: ["Drama"],
    contentRating: "PG-13",
    popularity,
  };
}

describe("LRUCache", () => {
  it("rejects non-positive capacities", () => {
    expect(() => new LRUCache({ capacity: 0 })).toThrow(RangeError);
    expect(() => new LRUCache({ capacity: -5 })).toThrow(RangeError);
  });

  it("evicts least recently used key when full and refreshes recency on get", () => {
    const cache = new LRUCache<string, number>({ capacity: 2 });
    cache.set("a", 1);
    cache.set("b", 2);
    // Refresh 'a' so 'b' becomes LRU
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);

    expect(cache.has("b")).toBe(false);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);

    const stats = cache.getStats();
    expect(stats.evictions).toBe(1);
    expect(stats.hits).toBe(3);
    expect(stats.misses).toBe(0);
  });

  it("expires entries after ttlMs using deterministic clock", () => {
    let clock = 1000;
    const cache = new LRUCache<string, string>({
      capacity: 5,
      ttlMs: 500,
      now: () => clock,
    });

    cache.set("interstellar", "hit");
    expect(cache.get("interstellar")).toBe("hit");

    clock = 1499;
    expect(cache.has("interstellar")).toBe(true);

    clock = 1500;
    expect(cache.get("interstellar")).toBeUndefined();
    expect(cache.getStats().expirations).toBe(1);
    expect(cache.getStats().misses).toBe(1);
  });

  it("overwrites existing keys without false eviction", () => {
    const cache = new LRUCache<string, number>({ capacity: 2 });
    cache.set("x", 10);
    cache.set("y", 20);
    cache.set("x", 99);
    expect(cache.size).toBe(2);
    expect(cache.get("x")).toBe(99);
    expect(cache.get("y")).toBe(20);
    expect(cache.getStats().evictions).toBe(0);
  });
});

describe("MovieSearchCache", () => {
  it("normalizes whitespace and casing for exact cache hits", () => {
    const cache = new MovieSearchCache({ capacity: 10 });
    const movies = [makeMovie("m1", "Inception", 900)];
    cache.store("inception", movies, 1);

    const hit = cache.resolve("  INCEPTION  ", 10);
    expect(hit).not.toBeNull();
    expect(hit?.source).toBe("exact-cache");
    expect(hit?.results).toHaveLength(1);
    expect(hit?.results[0]?.title).toBe("Inception");
  });

  it("narrows exhaustive prefix results locally without redundant API calls", () => {
    const cache = new MovieSearchCache({ capacity: 20 });
    const prefixMovies = [
      makeMovie("m1", "Interstellar", 950),
      makeMovie("m2", "Inside Out", 900),
      makeMovie("m3", "Internal Affairs", 400),
      makeMovie("m4", "Interview with the Vampire", 500),
    ];
    // totalMatches === results.length => exhaustive
    cache.store("in", prefixMovies, 4);

    cache.recordIntent();
    cache.recordNetworkRequest(12);

    cache.recordIntent();
    const narrowed = cache.resolve("inter", 10);
    expect(narrowed).not.toBeNull();
    expect(narrowed?.source).toBe("prefix-cache");
    expect(narrowed?.results.map((m) => m.title)).toEqual([
      "Interstellar",
      "Interview with the Vampire",
      "Internal Affairs",
    ]);

    cache.recordIntent();
    const narrowedFurther = cache.resolve("interst", 10);
    expect(narrowedFurther?.results.map((m) => m.title)).toEqual([
      "Interstellar",
    ]);

    const telemetry = cache.getTelemetry();
    expect(telemetry.networkRequests).toBe(1);
    expect(telemetry.prefixCacheHits).toBe(2);
    expect(telemetry.apiCallReductionPct).toBeGreaterThanOrEqual(66);
  });

  it("does NOT falsely narrow non-exhaustive prefix caches", () => {
    const cache = new MovieSearchCache({ capacity: 20 });
    const top10 = [makeMovie("m1", "The Dark Knight", 1000)];
    // Server had 250 total matches for "the", only returned top 10
    cache.store("the", top10, 250);

    expect(cache.resolve("the matrix", 10)).toBeNull();
  });
});
