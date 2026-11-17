import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@repo/db";
import { createApp } from "../src/app.js";
import { movieSearchIndex } from "../src/services/movieSearchIndex.js";

const app = createApp({ enableRateLimit: false });

describe("Frames REST API integration tests (PostgreSQL + 10,500+ movies)", () => {
  const testPuzzleDate = "2026-09-10";
  let originalStats: {
    id: string;
    movieId: string;
    plays: number;
    wins: number;
    totalGuesses: number;
  } | null = null;

  beforeAll(async () => {
    await movieSearchIndex.ensureLoaded(true);
    const existing = await db.dailyPuzzle.findFirst({
      where: { date: new Date(`${testPuzzleDate}T00:00:00.000Z`) },
      select: {
        id: true,
        movieId: true,
        plays: true,
        wins: true,
        totalGuesses: true,
      },
    });
    if (existing) {
      originalStats = existing;
    }
  });

  afterAll(async () => {
    if (originalStats) {
      await db.dailyPuzzle.update({
        where: { id: originalStats.id },
        data: {
          plays: originalStats.plays,
          wins: originalStats.wins,
          totalGuesses: originalStats.totalGuesses,
        },
      });
    }
    await db.$disconnect();
  });

  it("GET /api/v1/health reports db health, 10,500+ catalog, and security headers", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.catalogCount).toBeGreaterThanOrEqual(10_500);
    expect(res.headers["x-request-id"]).toBeTruthy();
    expect(res.headers["x-response-time"]).toMatch(/^\d+\.\d+ms$/);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
  });

  it("validates GET /api/v1/movies/search inputs strictly on server", async () => {
    const empty = await request(app).get("/api/v1/movies/search?q=");
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");

    const missing = await request(app).get("/api/v1/movies/search");
    expect(missing.status).toBe(400);

    const badLimit = await request(app).get(
      "/api/v1/movies/search?q=dune&limit=50",
    );
    expect(badLimit.status).toBe(400);

    const badRange = await request(app).get(
      "/api/v1/movies/search?q=dune&yearFrom=2024&yearTo=2000",
    );
    expect(badRange.status).toBe(400);

    const tooLong = await request(app).get(
      `/api/v1/movies/search?q=${"x".repeat(101)}`,
    );
    expect(tooLong.status).toBe(400);
  });

  it("serves low-latency search (<50ms) with ETag / 304 caching across 10,500+ DB records", async () => {
    const queries = [
      "interstellar",
      "inception",
      "dark knight",
      "parasite",
      "silent",
      "crimson",
      "midnight",
      "horizon",
      "vienna",
      "dune",
    ];

    for (const q of queries) {
      const res = await request(app).get(
        `/api/v1/movies/search?q=${encodeURIComponent(q)}&limit=10`,
      );
      expect(res.status).toBe(200);
      expect(res.body.latencyMs).toBeLessThan(50);
      expect(Number(res.headers["x-search-latency-ms"])).toBeLessThan(50);
      expect(res.headers["cache-control"]).toContain("max-age=60");
      expect(res.headers.etag).toBeTruthy();
    }

    const first = await request(app).get("/api/v1/movies/search?q=inception");
    expect(first.body.results[0]?.title).toBe("Inception");
    const etag = first.headers.etag!;

    const second = await request(app)
      .get("/api/v1/movies/search?q=inception")
      .set("If-None-Match", etag);
    expect(second.status).toBe(304);

    // Also verify direct PostgreSQL trigram/prefix query latency stays < 50ms
    const pgResult = await movieSearchIndex.searchPostgresDirect("inter", 10);
    expect(pgResult.results.length).toBeGreaterThan(0);
    expect(pgResult.latencyMs).toBeLessThan(50);
  });

  it("GET /api/v1/puzzle/daily never leaks the secret target movie", async () => {
    const res = await request(app).get(
      `/api/v1/puzzle/daily?date=${testPuzzleDate}`,
    );
    expect(res.status).toBe(200);
    expect(res.body.date).toBe(testPuzzleDate);
    expect(res.body.puzzleNumber).toBe(5);
    expect(res.body.maxGuesses).toBe(10);
    expect(res.body.attributeCount).toBe(8);
    expect(res.body.totalCatalogCount).toBeGreaterThanOrEqual(10_500);
    expect(res.body.movie).toBeUndefined();
    expect(res.body.answer).toBeUndefined();

    const badDate = await request(app).get(
      "/api/v1/puzzle/daily?date=2026-02-30",
    );
    expect(badDate.status).toBe(400);

    const futureDate = await request(app).get(
      "/api/v1/puzzle/daily?date=2028-01-01",
    );
    expect(futureDate.status).toBe(400);
  });

  it("GET /api/v1/puzzle/archive paginates past puzzles cleanly", async () => {
    const res = await request(app).get(
      "/api/v1/puzzle/archive?page=1&pageSize=5",
    );
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items.length).toBeLessThanOrEqual(5);
    expect(res.body.items[0].movie).toBeUndefined();

    const invalid = await request(app).get(
      "/api/v1/puzzle/archive?page=0&pageSize=5",
    );
    expect(invalid.status).toBe(400);
  });

  it("POST /api/v1/guesses validates inputs, evaluates attributes, and reveals answer only on win/game over", async () => {
    const invalidPayload = await request(app)
      .post("/api/v1/guesses")
      .send({ movieId: "../bad-id", guessNumber: 1 });
    expect(invalidPayload.status).toBe(400);

    const missingMovie = await request(app)
      .post("/api/v1/guesses")
      .send({ movieId: "nonexistent_id_123", puzzleDate: testPuzzleDate });
    expect(missingMovie.status).toBe(404);

    // Find a wrong movie vs target movie for testPuzzleDate
    const puzzleRow = await db.dailyPuzzle.findUnique({
      where: { date: new Date(`${testPuzzleDate}T00:00:00.000Z`) },
      include: { movie: true },
    });
    expect(puzzleRow).not.toBeNull();
    const targetId = puzzleRow!.movieId;

    const wrongMovie = await db.movie.findFirst({
      where: { id: { not: targetId } },
      select: { id: true },
    });
    expect(wrongMovie).not.toBeNull();

    // Non-terminal wrong guess: must NOT reveal answer
    const guess1 = await request(app)
      .post("/api/v1/guesses")
      .send({
        movieId: wrongMovie!.id,
        puzzleDate: testPuzzleDate,
        guessNumber: 1,
      });
    expect(guess1.status).toBe(200);
    expect(guess1.body.won).toBe(false);
    expect(guess1.body.isGameOver).toBe(false);
    expect(guess1.body.answer).toBeUndefined();
    expect(guess1.body.evaluation.attributes).toHaveLength(8);

    // Final guess (10th) loss: reveals answer
    const guess10 = await request(app)
      .post("/api/v1/guesses")
      .send({
        movieId: wrongMovie!.id,
        puzzleDate: testPuzzleDate,
        guessNumber: 10,
      });
    expect(guess10.status).toBe(200);
    expect(guess10.body.won).toBe(false);
    expect(guess10.body.isGameOver).toBe(true);
    expect(guess10.body.answer?.id).toBe(targetId);

    // Winning guess: won=true, isGameOver=true, answer revealed
    const winningGuess = await request(app)
      .post("/api/v1/guesses")
      .send({
        movieId: targetId,
        puzzleDate: testPuzzleDate,
        guessNumber: 3,
      });
    expect(winningGuess.status).toBe(200);
    expect(winningGuess.body.won).toBe(true);
    expect(winningGuess.body.isGameOver).toBe(true);
    expect(winningGuess.body.answer?.id).toBe(targetId);
    expect(
      winningGuess.body.evaluation.attributes.every(
        (a: { status: string }) => a.status === "exact",
      ),
    ).toBe(true);
  });

  it("returns 429 Too Many Requests when rate limit is exceeded and 404 JSON on unknown routes", async () => {
    const limitedApp = createApp({
      enableRateLimit: true,
      config: { rateLimitMaxRequests: 2, rateLimitWindowMs: 60_000 },
    });

    const r1 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r1.status).toBe(404);
    expect(r1.body.error.code).toBe("ROUTE_NOT_FOUND");

    const r2 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r2.status).toBe(404);

    const r3 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(r3.headers["retry-after"]).toBeTruthy();
  });
});
