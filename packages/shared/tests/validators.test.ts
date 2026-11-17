import { describe, expect, it } from "vitest";
import {
  archiveQuerySchema,
  guessSubmissionSchema,
  isAllowedPuzzleDate,
  isValidCalendarDate,
  movieIdParamSchema,
  searchQuerySchema,
} from "../src/validators.js";

describe("validators", () => {
  it("validates and coerces valid search queries", () => {
    const parsed = searchQuerySchema.safeParse({
      q: "  Interstellar ",
      limit: "12",
      yearFrom: "2000",
      yearTo: "2020",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).toEqual({
        q: "Interstellar",
        limit: 12,
        yearFrom: 2000,
        yearTo: 2020,
      });
    }
  });

  it("rejects malicious control characters, oversized queries, and inverted year bounds", () => {
    expect(searchQuerySchema.safeParse({ q: "in\u0000ception" }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: "   " }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: "a".repeat(101) }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: "dune", limit: 100 }).success).toBe(false);
    expect(
      searchQuerySchema.safeParse({ q: "dune", yearFrom: 2022, yearTo: 2010 })
        .success,
    ).toBe(false);
  });

  it("validates calendar dates and rejects impossible or far-future dates", () => {
    expect(isValidCalendarDate("2026-02-28")).toBe(true);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);

    const now = new Date("2026-12-18T12:00:00.000Z");
    expect(isAllowedPuzzleDate("2026-12-18", now)).toBe(true);
    expect(isAllowedPuzzleDate("2026-12-25", now)).toBe(false);
    expect(isAllowedPuzzleDate("2025-12-01", now)).toBe(false);
  });

  it("validates guess submissions and movie id params", () => {
    const valid = guessSubmissionSchema.safeParse({
      movieId: "cm0movie_123",
      puzzleDate: "2026-12-18",
      guessNumber: 3,
    });
    expect(valid.success).toBe(true);

    expect(
      guessSubmissionSchema.safeParse({ movieId: "../etc/passwd" }).success,
    ).toBe(false);
    expect(
      guessSubmissionSchema.safeParse({ movieId: "mov_1", guessNumber: 11 })
        .success,
    ).toBe(false);
    expect(movieIdParamSchema.safeParse({ id: "mov_123" }).success).toBe(true);
    expect(movieIdParamSchema.safeParse({ id: "bad id!" }).success).toBe(false);
    expect(archiveQuerySchema.safeParse({ page: "2", pageSize: "20" }).success).toBe(
      true,
    );
  });
});
