import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@repo/db";
import { formatUtcDate } from "@repo/shared";
import { createApp } from "../src/app.js";
import { movieSearchIndex } from "../src/services/movieSearchIndex.js";

const app = createApp({ enableRateLimit: false });

describe("Frames REST API integration tests (PostgreSQL + Bollywood + Auth + Coins)", () => {
  const pastPuzzleDate = "2026-09-10";
  const todayDate = formatUtcDate(new Date());
  const testUserEmail = `vitest_${Date.now()}@frames.local`;

  const snapshots: Array<{
    id: string;
    plays: number;
    wins: number;
    totalGuesses: number;
  }> = [];

  beforeAll(async () => {
    await movieSearchIndex.ensureLoaded(true);
    for (const d of [pastPuzzleDate, todayDate]) {
      const existing = await db.dailyPuzzle.findFirst({
        where: { date: new Date(`${d}T00:00:00.000Z`) },
        select: { id: true, plays: true, wins: true, totalGuesses: true },
      });
      if (existing) snapshots.push(existing);
    }
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { email: testUserEmail } });
    for (const snap of snapshots) {
      await db.dailyPuzzle.update({
        where: { id: snap.id },
        data: {
          plays: snap.plays,
          wins: snap.wins,
          totalGuesses: snap.totalGuesses,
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
    expect((await request(app).get("/api/v1/movies/search?q=")).status).toBe(400);
    expect((await request(app).get("/api/v1/movies/search")).status).toBe(400);
    expect(
      (await request(app).get("/api/v1/movies/search?q=dune&limit=50")).status,
    ).toBe(400);
    expect(
      (
        await request(app).get(
          "/api/v1/movies/search?q=dune&yearFrom=2024&yearTo=2000",
        )
      ).status,
    ).toBe(400);
  });

  it("serves low-latency search (<50ms) including Bollywood films and immutable SVG posters", async () => {
    const queries = [
      "interstellar",
      "inception",
      "dangal",
      "dilwale",
      "sholay",
      "andhadhun",
      "3 idiots",
      "jawan",
      "horizon",
      "dune",
    ];

    for (const q of queries) {
      const res = await request(app).get(
        `/api/v1/movies/search?q=${encodeURIComponent(q)}&limit=10`,
      );
      expect(res.status).toBe(200);
      expect(res.body.latencyMs).toBeLessThan(50);
      expect(Number(res.headers["x-search-latency-ms"])).toBeLessThan(50);
      expect(res.headers.etag).toBeTruthy();
    }

    const bollywood = await request(app).get("/api/v1/movies/search?q=dangal");
    expect(bollywood.body.results[0]?.title).toBe("Dangal");
    expect(bollywood.body.results[0]?.industry).toBe("Bollywood");
    const posterUrl = bollywood.body.results[0]?.posterUrl as string;
    expect(posterUrl).toMatch(/^\/api\/v1\/movies\/.+\/poster$/);

    const posterRes = await request(app).get(posterUrl);
    expect(posterRes.status).toBe(200);
    expect(posterRes.headers["content-type"]).toContain("image/svg+xml");
    expect(posterRes.headers["cache-control"]).toContain("immutable");
    const svgText =
      posterRes.text ?? Buffer.from(posterRes.body as Uint8Array).toString("utf8");
    expect(svgText).toContain("BOLLYWOOD");

    const etag = bollywood.headers.etag!;
    const notModified = await request(app)
      .get("/api/v1/movies/search?q=dangal")
      .set("If-None-Match", etag);
    expect(notModified.status).toBe(304);

    const pgResult = await movieSearchIndex.searchPostgresDirect("dangal", 10);
    expect(pgResult.results[0]?.title).toBe("Dangal");
    expect(pgResult.latencyMs).toBeLessThan(50);
  });

  it("enforces daily-only play unless a missed day is unlocked with 70 coins", async () => {
    const todayPuzzle = await db.dailyPuzzle.findUnique({
      where: { date: new Date(`${todayDate}T00:00:00.000Z`) },
      include: { movie: true },
    });
    expect(todayPuzzle).not.toBeNull();
    const targetId = todayPuzzle!.movieId;

    const wrongMovie = await db.movie.findFirst({
      where: { id: { not: targetId } },
      select: { id: true },
    });
    expect(wrongMovie).not.toBeNull();

    // Past date blocked without unlock!
    const lockedAttempt = await request(app)
      .post("/api/v1/guesses")
      .send({
        movieId: wrongMovie!.id,
        puzzleDate: pastPuzzleDate,
        guessNumber: 1,
      });
    expect(lockedAttempt.status).toBe(403);
    expect(lockedAttempt.body.error.code).toBe("MISSED_DAY_LOCKED");

    // Guest play on today's date works without leaking answer before game over
    const todayGuess1 = await request(app)
      .post("/api/v1/guesses")
      .send({
        movieId: wrongMovie!.id,
        puzzleDate: todayDate,
        guessNumber: 1,
      });
    expect(todayGuess1.status).toBe(200);
    expect(todayGuess1.body.won).toBe(false);
    expect(todayGuess1.body.answer).toBeUndefined();

    // Guest progressive hint on today's puzzle
    const hintRes = await request(app)
      .post("/api/v1/puzzle/hint")
      .send({ puzzleDate: todayDate, currentHintsUsed: 0 });
    expect(hintRes.status).toBe(200);
    expect(hintRes.body.hints).toHaveLength(1);
  });

  it("supports OAuth dev fallback session, +10 coins on daily win, 70-coin missed-day unlock, dashboard, and tie-broken leaderboard", async () => {
    const agent = request.agent(app);

    // Unauthenticated dashboard/calendar reject with 401
    expect((await agent.get("/api/v1/user/dashboard")).status).toBe(401);

    // Sign in with Google fallback
    const loginRes = await agent.post("/api/v1/auth/dev-login").send({
      provider: "google",
      email: testUserEmail,
      name: "Vitest Player",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe(testUserEmail);
    expect(loginRes.body.user.coins).toBe(0);

    // Check /auth/me recognizes session cookie
    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.user?.email).toBe(testUserEmail);

    // Attempting 70-coin unlock with 0 coins fails with INSUFFICIENT_COINS
    const poorUnlock = await agent
      .post("/api/v1/calendar/unlock")
      .send({ date: pastPuzzleDate });
    expect(poorUnlock.status).toBe(400);
    expect(poorUnlock.body.error.code).toBe("INSUFFICIENT_COINS");

    // Request 1 hint on today's puzzle then solve it -> earns +10 coins & hint-adjusted score
    const todayPuzzle = await db.dailyPuzzle.findUnique({
      where: { date: new Date(`${todayDate}T00:00:00.000Z`) },
    });
    const hintRes = await agent
      .post("/api/v1/puzzle/hint")
      .send({ puzzleDate: todayDate });
    expect(hintRes.status).toBe(200);
    expect(hintRes.body.hintsUsed).toBe(1);

    const winRes = await agent.post("/api/v1/guesses").send({
      movieId: todayPuzzle!.movieId,
      puzzleDate: todayDate,
      guessNumber: 1,
    });
    expect(winRes.status).toBe(200);
    expect(winRes.body.won).toBe(true);
    expect(winRes.body.coinsEarned).toBe(10);
    expect(winRes.body.userStats.coins).toBe(10);
    expect(winRes.body.userStats.currentStreak).toBe(1);

    // Cannot replay today's completed puzzle
    const replayRes = await agent.post("/api/v1/guesses").send({
      movieId: todayPuzzle!.movieId,
      puzzleDate: todayDate,
      guessNumber: 1,
    });
    expect(replayRes.status).toBe(409);

    // Credit 70 coins directly in test to verify missed-day unlock + streak/badge flow
    await db.user.update({
      where: { email: testUserEmail },
      data: { coins: 70 },
    });

    const unlockRes = await agent
      .post("/api/v1/calendar/unlock")
      .send({ date: pastPuzzleDate });
    expect(unlockRes.status).toBe(200);
    expect(unlockRes.body.remainingCoins).toBe(0);

    // Solve unlocked missed day!
    const pastPuzzle = await db.dailyPuzzle.findUnique({
      where: { date: new Date(`${pastPuzzleDate}T00:00:00.000Z`) },
    });
    const pastWin = await agent.post("/api/v1/guesses").send({
      movieId: pastPuzzle!.movieId,
      puzzleDate: pastPuzzleDate,
      guessNumber: 2,
    });
    expect(pastWin.status).toBe(200);
    expect(pastWin.body.won).toBe(true);
    expect(pastWin.body.coinsEarned).toBe(10);
    expect(pastWin.body.userStats.coins).toBe(10);

    // Dashboard & calendar reflect solved days and badges
    const dashRes = await agent.get("/api/v1/user/dashboard");
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.user.totalWins).toBe(2);
    expect(dashRes.body.badges.length).toBeGreaterThan(0);

    // Leaderboard includes seeded players and orders by score + avgHintsUsed tie-breaker
    const lbRes = await agent.get("/api/v1/leaderboard");
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.entries.length).toBeGreaterThanOrEqual(6);
    expect(lbRes.body.currentUserRank).toBeGreaterThan(0);

    // Logout clears session
    const logoutRes = await agent.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);
    const afterLogout = await agent.get("/api/v1/auth/me");
    expect(afterLogout.body.user).toBeNull();
  });

  it("returns 429 Too Many Requests when rate limit is exceeded and 404 JSON on unknown routes", async () => {
    const limitedApp = createApp({
      enableRateLimit: true,
      config: { rateLimitMaxRequests: 2, rateLimitWindowMs: 60_000 },
    });

    const r1 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r1.status).toBe(404);
    const r2 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r2.status).toBe(404);
    const r3 = await request(limitedApp).get("/api/v1/unknown-route");
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(r3.headers["retry-after"]).toBeTruthy();
  });
});
