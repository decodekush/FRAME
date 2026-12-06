import { describe, expect, it } from "vitest";
import {
  MAX_GUESSES,
  computePuzzleNumber,
  deriveKnownClues,
  evaluateGuess,
  formatBoxOffice,
  generateShareGrid,
} from "../src/game-engine.js";
import type { MovieDto } from "../src/types.js";

const interstellar: MovieDto = {
  id: "mov_interstellar",
  title: "Interstellar",
  normalizedTitle: "interstellar",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_interstellar/poster",
  genres: ["Sci-Fi", "Drama", "Adventure"],
  releaseYear: 2014,
  boxOffice: 731_000_000,
  contentRating: "PG-13",
  criticsScore: 8.7,
  studio: "Paramount Pictures",
  topCast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain"],
  director: "Christopher Nolan",
  popularity: 990,
};

const inception: MovieDto = {
  id: "mov_inception",
  title: "Inception",
  normalizedTitle: "inception",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_inception/poster",
  genres: ["Sci-Fi", "Action", "Thriller"],
  releaseYear: 2010,
  boxOffice: 839_000_000,
  contentRating: "PG-13",
  criticsScore: 8.8,
  studio: "Warner Bros. Pictures",
  topCast: ["Leonardo DiCaprio", "Joseph Gordon-Levitt", "Elliot Page"],
  director: "Christopher Nolan",
  popularity: 995,
};

const toyStory: MovieDto = {
  id: "mov_toy_story",
  title: "Toy Story",
  normalizedTitle: "toy story",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_toy_story/poster",
  genres: ["Animation", "Comedy", "Family"],
  releaseYear: 1995,
  boxOffice: 394_400_000,
  contentRating: "G",
  criticsScore: 8.3,
  studio: "Pixar",
  topCast: ["Tom Hanks", "Tim Allen", "Don Rickles"],
  director: "John Lasseter",
  popularity: 970,
};

const findingNemo: MovieDto = {
  id: "mov_finding_nemo",
  title: "Finding Nemo",
  normalizedTitle: "finding nemo",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_finding_nemo/poster",
  genres: ["Animation", "Adventure", "Family"],
  releaseYear: 2003,
  boxOffice: 941_600_000,
  contentRating: "G",
  criticsScore: 8.2,
  studio: "Walt Disney Pictures",
  topCast: ["Albert Brooks", "Ellen DeGeneres", "Alexander Gould"],
  director: "Andrew Stanton",
  popularity: 940,
};

describe("game-engine", () => {
  it("computes puzzle numbers relative to launch date 2026-09-06", () => {
    expect(computePuzzleNumber("2026-09-06")).toBe(1);
    expect(computePuzzleNumber("2026-09-08")).toBe(3);
    expect(computePuzzleNumber("2026-12-18")).toBe(104);
  });

  it("formats box office totals concisely including > $2B movies", () => {
    expect(formatBoxOffice(2_923_706_026)).toBe("$2.92B");
    expect(formatBoxOffice(731_000_000)).toBe("$731.0M");
    expect(formatBoxOffice(850_000)).toBe("$850K");
    expect(formatBoxOffice(0)).toBe("$0");
  });

  it("returns all exact attributes when guess matches target movie", () => {
    const result = evaluateGuess(interstellar, interstellar);
    expect(result.isCorrect).toBe(true);
    expect(result.attributes).toHaveLength(8);
    expect(result.attributes.every((a) => a.status === "exact")).toBe(true);
    expect(result.attributes.every((a) => a.direction === "none")).toBe(true);
  });

  it("computes close numeric, directional, genre overlap, and director exact hints", () => {
    const result = evaluateGuess(inception, interstellar);
    expect(result.isCorrect).toBe(false);

    const byKey = new Map(result.attributes.map((a) => [a.key, a]));

    // 2010 vs 2014 => within 5 years => close, higher
    expect(byKey.get("releaseYear")?.status).toBe("close");
    expect(byKey.get("releaseYear")?.direction).toBe("higher");

    // Sci-Fi overlap => close
    expect(byKey.get("genres")?.status).toBe("close");
    expect(byKey.get("genres")?.matchedItems).toEqual(["Sci-Fi"]);

    // 839M vs 731M => within 25% => close, lower
    expect(byKey.get("boxOffice")?.status).toBe("close");
    expect(byKey.get("boxOffice")?.direction).toBe("lower");

    // PG-13 === PG-13
    expect(byKey.get("contentRating")?.status).toBe("exact");

    // 8.8 vs 8.7 => within 0.8 => close, lower
    expect(byKey.get("criticsScore")?.status).toBe("close");
    expect(byKey.get("criticsScore")?.direction).toBe("lower");

    // Warner Bros vs Paramount => miss
    expect(byKey.get("studio")?.status).toBe("miss");

    // Christopher Nolan === Christopher Nolan => exact
    expect(byKey.get("director")?.status).toBe("exact");

    // Cast => miss
    expect(byKey.get("topCast")?.status).toBe("miss");
  });

  it("marks same parent studio conglomerate as close", () => {
    const result = evaluateGuess(toyStory, findingNemo);
    const studio = result.attributes.find((a) => a.key === "studio");
    expect(studio?.status).toBe("close");
    expect(studio?.detail).toBe("Same parent studio");
  });

  it("derives deductive clue ranges and builds spoiler-free Wordle share grid", () => {
    const eval1 = evaluateGuess(inception, interstellar);
    const eval2 = evaluateGuess(toyStory, interstellar);
    const clues = deriveKnownClues([eval1, eval2]);

    expect(clues.yearMin).toBe(2011);
    expect(clues.exactRating).toBe("PG-13");
    expect(clues.exactDirector).toBe("Christopher Nolan");
    expect(clues.matchedGenres).toContain("Sci-Fi");
    expect(clues.eliminatedGenres).toContain("Animation");

    const winEval = evaluateGuess(interstellar, interstellar);
    const grid = generateShareGrid(104, [eval1, winEval], MAX_GUESSES, true);
    expect(grid).toContain("Frames #104 — 2/10");
    expect(grid).not.toContain("Interstellar");
    expect(grid).toContain("🟩🟩🟩🟩🟩🟩🟩🟩");
  });
});
