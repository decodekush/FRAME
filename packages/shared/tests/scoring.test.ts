import { describe, expect, it } from "vitest";
import {
  COINS_PER_WIN,
  MISSED_DAY_UNLOCK_COST,
  buildMovieHints,
  computePuzzleScore,
  evaluateBadges,
  recomputeStreaks,
} from "../src/scoring.js";
import type { MovieDto } from "../src/types.js";

const dangal: MovieDto = {
  id: "mov_dangal",
  title: "Dangal",
  normalizedTitle: "dangal",
  industry: "Bollywood",
  posterUrl: "/api/v1/movies/mov_dangal/poster",
  genres: ["Biography", "Drama", "Sport"],
  releaseYear: 2016,
  boxOffice: 310_000_000,
  contentRating: "PG",
  criticsScore: 8.3,
  studio: "Aamir Khan Productions",
  topCast: ["Aamir Khan", "Fatima Sana Shaikh", "Sanya Malhotra"],
  director: "Nitesh Tiwari",
};

describe("scoring, streaks, hints, and badges", () => {
  it("rewards solving with fewer guesses and fewer hints, and discounts missed-day recovery", () => {
    expect(COINS_PER_WIN).toBe(10);
    expect(MISSED_DAY_UNLOCK_COST).toBe(70);

    const noHint = computePuzzleScore({
      guessesUsed: 3,
      hintsUsed: 0,
      currentStreakBeforeSolve: 5,
      isMissedDayRecovery: false,
    });
    const oneHint = computePuzzleScore({
      guessesUsed: 3,
      hintsUsed: 1,
      currentStreakBeforeSolve: 5,
      isMissedDayRecovery: false,
    });
    const threeHints = computePuzzleScore({
      guessesUsed: 3,
      hintsUsed: 3,
      currentStreakBeforeSolve: 5,
      isMissedDayRecovery: false,
    });
    const recovery = computePuzzleScore({
      guessesUsed: 3,
      hintsUsed: 0,
      currentStreakBeforeSolve: 5,
      isMissedDayRecovery: true,
    });

    expect(noHint.totalScore).toBeGreaterThan(oneHint.totalScore);
    expect(oneHint.totalScore).toBeGreaterThan(threeHints.totalScore);
    expect(recovery.totalScore).toBeLessThan(noHint.totalScore);
    expect(recovery.totalScore).toBe(Math.round(noHint.totalScore * 0.85));
  });

  it("recomputes streaks dynamically and bridges gaps when a missed day is recovered", () => {
    // Missing 2026-12-16 splits the streak before recovery
    const withGap = recomputeStreaks(
      ["2026-12-14", "2026-12-15", "2026-12-17", "2026-12-18"],
      "2026-12-18",
    );
    expect(withGap.currentStreak).toBe(2);
    expect(withGap.maxStreak).toBe(2);

    // Recovering 2026-12-16 bridges the full 5-day streak!
    const repaired = recomputeStreaks(
      ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"],
      "2026-12-18",
    );
    expect(repaired.currentStreak).toBe(5);
    expect(repaired.maxStreak).toBe(5);

    // Streak stays alive before solving today if yesterday was solved
    const pendingToday = recomputeStreaks(
      ["2026-12-16", "2026-12-17"],
      "2026-12-18",
    );
    expect(pendingToday.currentStreak).toBe(2);
  });

  it("evaluates milestone (30/50/100/200/300/365) and monthly perfect badges", () => {
    // Build every day of September 2026 from launch 2026-09-06..2026-09-30 (25 days)
    // plus 5 days of October 2026 -> 30 days total
    const dates: string[] = [];
    for (let d = 6; d <= 30; d += 1) {
      dates.push(`2026-09-${String(d).padStart(2, "0")}`);
    }
    for (let d = 1; d <= 5; d += 1) {
      dates.push(`2026-10-${String(d).padStart(2, "0")}`);
    }

    const badges = evaluateBadges(dates, new Map(), "2026-12-18");
    const sepBadge = badges.find((b) => b.badgeCode === "MONTH_2026_09");
    const octBadge = badges.find((b) => b.badgeCode === "MONTH_2026_10");
    const streak30 = badges.find((b) => b.badgeCode === "STREAK_30");
    const streak50 = badges.find((b) => b.badgeCode === "STREAK_50");

    expect(sepBadge?.unlocked).toBe(true);
    expect(octBadge?.unlocked).toBe(false);
    expect(streak30?.unlocked).toBe(true);
    expect(streak50?.unlocked).toBe(false);
    expect(streak50?.progress).toBe(30);
  });

  it("builds progressive non-spoilery movie hints", () => {
    const h2 = buildMovieHints(dangal, 2);
    expect(h2).toHaveLength(2);
    expect(h2[0]?.text).toContain("Bollywood");
    expect(h2[1]?.text).toContain("Aamir Khan");

    const h3 = buildMovieHints(dangal, 3);
    expect(h3[2]?.text).toContain('Starts with "D"');
  });
});
