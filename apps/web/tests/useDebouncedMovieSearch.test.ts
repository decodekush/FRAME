import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchResponse } from "@repo/shared";
import { useDebouncedMovieSearch } from "../hooks/useDebouncedMovieSearch";

function makeSearchResponse(
  query: string,
  titles: string[],
  totalMatches = titles.length,
): SearchResponse {
  return {
    query,
    normalizedQuery: query.trim().toLowerCase(),
    count: titles.length,
    totalMatches,
    latencyMs: 3.4,
    results: titles.map((title, idx) => {
      const id = `mov_${title.toLowerCase().replace(/\s+/g, "_")}_${idx}`;
      return {
        id,
        title,
        normalizedTitle: title.toLowerCase(),
        industry: "Hollywood",
        posterUrl: `/api/v1/movies/${id}/poster`,
        releaseYear: 2010 + idx,
        director: "Christopher Nolan",
        genres: ["Sci-Fi", "Drama"],
        contentRating: "PG-13",
        popularity: 990 - idx * 5,
      };
    }),
  };
}

describe("useDebouncedMovieSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("cuts redundant REST API calls by >=70% via debouncing, exact LRU hits, and exhaustive prefix refinement", async () => {
    const fetcher = vi.fn(
      async (q: string): Promise<SearchResponse> => {
        const lower = q.toLowerCase();
        if (lower === "in") {
          return makeSearchResponse(q, [
            "Inception",
            "Interstellar",
            "Inside Out",
            "Inglourious Basterds",
          ]);
        }
        if (lower === "inter") {
          return makeSearchResponse(q, ["Interstellar"]);
        }
        return makeSearchResponse(q, ["Inception"]);
      },
    );

    const { result } = renderHook(() =>
      useDebouncedMovieSearch({ debounceMs: 180, limit: 10, fetcher }),
    );

    // 1. Rapid typing "i" -> "in" within debounce window: only 1 network call fires
    act(() => {
      result.current.setQuery("i");
    });
    await act(async () => {
      vi.advanceTimersByTime(60);
    });
    act(() => {
      result.current.setQuery("in");
    });
    await act(async () => {
      vi.advanceTimersByTime(200);
    });

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.results.map((r) => r.title)).toContain("Interstellar");

    // 2. Typing further into exhaustive prefix ("int" -> "inte" -> "inter" -> "inters" -> "interst")
    // Since "in" returned all 4 matches (totalMatches === results.length), every subsequent refinement
    // resolves locally in <1ms with ZERO REST calls!
    for (const next of ["int", "inte", "inter", "inters", "interst"]) {
      act(() => {
        result.current.setQuery(next);
      });
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.lastSource).toBe("prefix-cache");
    expect(result.current.results.map((r) => r.title)).toEqual([
      "Interstellar",
    ]);

    // 3. Backspacing and repeating with different whitespace/casing hits exact LRU cache (<1ms)
    for (const revisit of ["inter", "  IN ", "INTERST", "InCePtIoN"]) {
      act(() => {
        result.current.setQuery(revisit);
      });
    }

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.lastSource).toBe("prefix-cache");
    expect(result.current.telemetry.apiCallReductionPct).toBeGreaterThanOrEqual(
      70,
    );
    expect(result.current.lastLatencyMs).toBeLessThan(50);
  });

  it("aborts in-flight AJAX requests when the user updates the query", async () => {
    const abortedSignals: AbortSignal[] = [];

    const fetcher = vi.fn(
      (q: string, _limit: number, signal: AbortSignal) =>
        new Promise<SearchResponse>((resolve, reject) => {
          abortedSignals.push(signal);
          signal.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
          setTimeout(() => {
            resolve(makeSearchResponse(q, ["Dune"]));
          }, 500);
        }),
    );

    const { result } = renderHook(() =>
      useDebouncedMovieSearch({ debounceMs: 100, limit: 10, fetcher }),
    );

    act(() => {
      result.current.setQuery("du");
    });
    await act(async () => {
      vi.advanceTimersByTime(110);
    });
    expect(abortedSignals).toHaveLength(1);
    expect(abortedSignals[0]?.aborted).toBe(false);

    // User keeps typing while "du" network request is still pending
    act(() => {
      result.current.setQuery("dune");
    });
    expect(abortedSignals[0]?.aborted).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(110);
    });
    await act(async () => {
      vi.advanceTimersByTime(550);
    });

    expect(result.current.results.map((r) => r.title)).toEqual(["Dune"]);
    expect(result.current.error).toBeNull();
  });
});
