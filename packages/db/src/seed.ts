import {
  COINS_PER_WIN,
  LAUNCH_DATE_UTC,
  computePuzzleNumber,
  computePuzzleScore,
  evaluateBadges,
  formatUtcDate,
  normalizeTitle,
  parseUtcDate,
  recomputeStreaks,
} from "@repo/shared";
import { db, ensureSearchIndexes } from "./index.js";
import { CURATED_MOVIES, type SeedMovieInput } from "./data/curated-movies.js";
import { generateCatalogMovies } from "./data/catalog-generator.js";

export const TARGET_CATALOG_SIZE = 10_600;
const BATCH_SIZE = 1000;

export function buildFullMovieCatalog(
  targetSize: number = TARGET_CATALOG_SIZE,
): SeedMovieInput[] {
  const existingKeys = new Set<string>(
    CURATED_MOVIES.map((m) => `${m.title.toLowerCase()}::${m.releaseYear}`),
  );
  const generatedNeeded = Math.max(0, targetSize - CURATED_MOVIES.length);
  const generated = generateCatalogMovies(generatedNeeded, existingKeys);
  return [...CURATED_MOVIES, ...generated];
}

const DEMO_LEADERBOARD_PLAYERS = [
  {
    email: "aarav.cinephile@frames.demo",
    name: "Aarav Mehta",
    username: "aarav_cinema",
    daysSolvedCount: 42,
    avgGuesses: 2.6,
    hintsPattern: [0, 0, 0, 0, 1],
    extraCoins: 140,
  },
  {
    email: "sophia.frame@frames.demo",
    name: "Sophia Lin",
    username: "sophia_reels",
    daysSolvedCount: 38,
    avgGuesses: 2.9,
    hintsPattern: [0, 0, 0, 1, 0],
    extraCoins: 90,
  },
  {
    email: "rohan.bolly@frames.demo",
    name: "Rohan Kapoor",
    username: "rohan_yrf",
    daysSolvedCount: 34,
    avgGuesses: 3.1,
    hintsPattern: [0, 0, 1, 0, 0],
    extraCoins: 80,
  },
  {
    email: "elena.auteur@frames.demo",
    name: "Elena Rostova",
    username: "elena_noir",
    daysSolvedCount: 31,
    avgGuesses: 3.4,
    hintsPattern: [0, 1, 0, 1, 0],
    extraCoins: 60,
  },
  {
    email: "devika.film@frames.demo",
    name: "Devika Iyer",
    username: "devika_cuts",
    daysSolvedCount: 24,
    avgGuesses: 3.2,
    hintsPattern: [0, 0, 0, 0, 1],
    extraCoins: 40,
  },
  {
    email: "marcus.critic@frames.demo",
    name: "Marcus Vance",
    username: "marcus_imax",
    daysSolvedCount: 19,
    avgGuesses: 3.8,
    hintsPattern: [0, 1, 1, 0, 0],
    extraCoins: 20,
  },
] as const;

async function seedLeaderboardPlayers(todayStr: string): Promise<void> {
  const puzzles = await db.dailyPuzzle.findMany({
    where: { date: { lte: parseUtcDate(todayStr) } },
    orderBy: { date: "desc" },
    take: 50,
    select: { id: true, date: true, movieId: true },
  });

  if (puzzles.length === 0) return;

  for (const player of DEMO_LEADERBOARD_PLAYERS) {
    const existing = await db.user.findUnique({
      where: { email: player.email },
      select: { id: true },
    });
    if (existing) continue;

    const solvedPuzzles = puzzles
      .slice(0, Math.min(player.daysSolvedCount, puzzles.length))
      .reverse();
    const solvedDates: string[] = [];
    let totalScore = 0;

    const user = await db.user.create({
      data: {
        email: player.email,
        name: player.name,
        username: player.username,
        avatarUrl: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(player.name)}`,
      },
    });

    for (let i = 0; i < solvedPuzzles.length; i += 1) {
      const p = solvedPuzzles[i]!;
      const dateStr = formatUtcDate(p.date);
      const guessesUsed = Math.max(
        1,
        Math.min(10, Math.round(player.avgGuesses + (i % 3) - 1)),
      );
      const hintsUsed =
        player.hintsPattern[i % player.hintsPattern.length] ?? 0;

      const breakdown = computePuzzleScore({
        guessesUsed,
        hintsUsed,
        currentStreakBeforeSolve: i,
        isMissedDayRecovery: false,
      });

      totalScore += breakdown.totalScore;
      solvedDates.push(dateStr);

      await db.puzzleAttempt.create({
        data: {
          userId: user.id,
          puzzleId: p.id,
          puzzleDate: p.date,
          guessesUsed,
          hintsUsed,
          guessMovieIds: [p.movieId],
          status: "won",
          isMissedDayUnlock: false,
          coinsEarned: COINS_PER_WIN,
          scoreEarned: breakdown.totalScore,
          completedAt: p.date,
        },
      });
    }

    const streaks = recomputeStreaks(solvedDates, todayStr);
    const badgeDtos = evaluateBadges(solvedDates, new Map(), todayStr).filter(
      (b) => b.unlocked,
    );

    await db.user.update({
      where: { id: user.id },
      data: {
        coins: solvedDates.length * COINS_PER_WIN + player.extraCoins,
        currentStreak: streaks.currentStreak,
        maxStreak: streaks.maxStreak,
        totalScore,
        totalWins: solvedDates.length,
        totalPlayed: solvedDates.length,
        lastSolvedDate: streaks.lastSolvedDate
          ? parseUtcDate(streaks.lastSolvedDate)
          : null,
      },
    });

    if (badgeDtos.length > 0) {
      await db.userBadge.createMany({
        data: badgeDtos.map((b) => ({
          userId: user.id,
          badgeCode: b.badgeCode,
          label: b.label,
          category: b.category,
        })),
        skipDuplicates: true,
      });
    }
  }
}

export async function seedDatabase(
  targetSize: number = TARGET_CATALOG_SIZE,
): Promise<{ totalMovies: number; totalPuzzles: number }> {
  await ensureSearchIndexes(db);

  const catalog = buildFullMovieCatalog(targetSize);

  for (let i = 0; i < catalog.length; i += BATCH_SIZE) {
    const chunk = catalog.slice(i, i + BATCH_SIZE).map((movie) => ({
      title: movie.title,
      normalizedTitle: normalizeTitle(movie.title),
      industry: movie.industry ?? "Hollywood",
      posterUrl: movie.posterUrl ?? null,
      genres: movie.genres,
      releaseYear: movie.releaseYear,
      boxOffice: BigInt(movie.boxOffice),
      contentRating: movie.contentRating,
      criticsScore: movie.criticsScore,
      studio: movie.studio,
      topCast: movie.topCast,
      director: movie.director,
      runtimeMinutes: movie.runtimeMinutes,
      popularity: movie.popularity,
    }));

    await db.movie.createMany({
      data: chunk,
      skipDuplicates: true,
    });
  }

  // Ensure curated movies have accurate industry metadata on existing rows
  for (const movie of CURATED_MOVIES) {
    if (movie.industry && movie.industry !== "Hollywood") {
      await db.movie.updateMany({
        where: { title: movie.title, releaseYear: movie.releaseYear },
        data: { industry: movie.industry },
      });
    }
  }

  const curatedTitles = CURATED_MOVIES.map((m) => m.title);
  const curatedRows = await db.movie.findMany({
    where: { title: { in: curatedTitles } },
    orderBy: [{ popularity: "desc" }, { title: "asc" }],
    select: { id: true, title: true },
  });

  if (curatedRows.length > 0) {
    const start = parseUtcDate(LAUNCH_DATE_UTC).getTime();
    const totalDays = 150; // Covers Sep 6, 2026 through early Feb 2027

    const puzzleRows: Array<{
      puzzleNumber: number;
      date: Date;
      movieId: string;
    }> = [];

    for (let offset = 0; offset < totalDays; offset += 1) {
      const puzzleDate = new Date(start + offset * 86_400_000);
      const dateStr = formatUtcDate(puzzleDate);
      const puzzleNumber = computePuzzleNumber(dateStr);
      const chosen = curatedRows[offset % curatedRows.length]!;
      puzzleRows.push({
        puzzleNumber,
        date: puzzleDate,
        movieId: chosen.id,
      });
    }

    await db.dailyPuzzle.createMany({
      data: puzzleRows,
      skipDuplicates: true,
    });
  }

  await seedLeaderboardPlayers(formatUtcDate(new Date()));

  const [totalMovies, totalPuzzles] = await Promise.all([
    db.movie.count(),
    db.dailyPuzzle.count(),
  ]);

  return { totalMovies, totalPuzzles };
}

const isExecutedDirectly =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") || process.argv[1].endsWith("seed.js"));

if (isExecutedDirectly) {
  seedDatabase()
    .then((summary) => {
      console.log(
        `Seeded database: ${summary.totalMovies} movies, ${summary.totalPuzzles} daily puzzles.`,
      );
      return db.$disconnect();
    })
    .catch(async (err) => {
      console.error("Failed to seed database:", err);
      await db.$disconnect();
      process.exit(1);
    });
}
