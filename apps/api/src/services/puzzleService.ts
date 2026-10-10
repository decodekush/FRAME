import { db, toMovieDto, type Movie } from "@repo/db";
import {
  MAX_GUESSES,
  computePuzzleNumber,
  evaluateGuess,
  formatUtcDate,
  isAllowedPuzzleDate,
  parseUtcDate,
  type ArchivePuzzleResponse,
  type DailyPuzzleSummary,
  type GuessResponse,
  type GuessSubmissionInput,
} from "@repo/shared";
import { HttpError } from "../middleware/requestContext.js";

function buildPuzzleStats(plays: number, wins: number, totalGuesses: number) {
  return {
    plays,
    wins,
    winRate: plays === 0 ? 0 : Number(((wins / plays) * 100).toFixed(1)),
    avgGuesses: wins === 0 ? 0 : Number((totalGuesses / wins).toFixed(1)),
  };
}

/**
 * Resolves or deterministically provisions a DailyPuzzle for a given valid UTC date.
 */
async function resolveDailyPuzzleWithMovie(dateStr: string): Promise<{
  id: string;
  puzzleNumber: number;
  date: Date;
  plays: number;
  wins: number;
  totalGuesses: number;
  movie: Movie;
}> {
  if (!isAllowedPuzzleDate(dateStr)) {
    throw new HttpError(
      400,
      "INVALID_PUZZLE_DATE",
      "Puzzle date must be between 2026-01-01 and today",
      { date: ["Requested puzzle date is outside the valid schedule range"] },
    );
  }

  const parsedDate = parseUtcDate(dateStr);
  const existing = await db.dailyPuzzle.findUnique({
    where: { date: parsedDate },
    include: { movie: true },
  });

  if (existing) {
    return existing;
  }

  // Deterministic fallback provisioning from popular iconic films
  const candidates = await db.movie.findMany({
    where: { popularity: { gte: 800 } },
    orderBy: [{ popularity: "desc" }, { id: "asc" }],
  });

  const pool =
    candidates.length > 0
      ? candidates
      : await db.movie.findMany({ take: 100, orderBy: { id: "asc" } });

  if (pool.length === 0) {
    throw new HttpError(
      503,
      "CATALOG_EMPTY",
      "Movie catalog has not been seeded yet",
    );
  }

  const puzzleNumber = computePuzzleNumber(dateStr);
  const selected = pool[(puzzleNumber - 1) % pool.length]!;

  try {
    return await db.dailyPuzzle.create({
      data: {
        puzzleNumber,
        date: parsedDate,
        movieId: selected.id,
      },
      include: { movie: true },
    });
  } catch {
    // Handle concurrent creation race safely
    const retried = await db.dailyPuzzle.findUnique({
      where: { date: parsedDate },
      include: { movie: true },
    });
    if (retried) return retried;
    throw new HttpError(
      500,
      "PUZZLE_PROVISION_FAILED",
      "Could not provision daily puzzle",
    );
  }
}

export async function getDailyPuzzleSummary(
  requestedDate?: string,
  catalogCountOverride?: number,
): Promise<DailyPuzzleSummary> {
  const dateStr = requestedDate ?? formatUtcDate(new Date());
  const puzzle = await resolveDailyPuzzleWithMovie(dateStr);
  const totalCatalogCount =
    catalogCountOverride && catalogCountOverride > 0
      ? catalogCountOverride
      : await db.movie.count();

  return {
    puzzleNumber: puzzle.puzzleNumber,
    date: formatUtcDate(puzzle.date),
    maxGuesses: MAX_GUESSES,
    attributeCount: 8,
    totalCatalogCount,
    stats: buildPuzzleStats(puzzle.plays, puzzle.wins, puzzle.totalGuesses),
  };
}

export async function getArchivePuzzles(
  page: number,
  pageSize: number,
): Promise<ArchivePuzzleResponse> {
  const todayUtc = parseUtcDate(formatUtcDate(new Date()));
  const skip = (page - 1) * pageSize;

  const [total, rows] = await Promise.all([
    db.dailyPuzzle.count({ where: { date: { lte: todayUtc } } }),
    db.dailyPuzzle.findMany({
      where: { date: { lte: todayUtc } },
      orderBy: { date: "desc" },
      skip,
      take: pageSize,
      select: {
        puzzleNumber: true,
        date: true,
        plays: true,
        wins: true,
      },
    }),
  ]);

  return {
    page,
    pageSize,
    total,
    items: rows.map((row) => ({
      puzzleNumber: row.puzzleNumber,
      date: formatUtcDate(row.date),
      plays: row.plays,
      wins: row.wins,
      winRate:
        row.plays === 0
          ? 0
          : Number(((row.wins / row.plays) * 100).toFixed(1)),
    })),
  };
}

export async function submitGuess(
  input: GuessSubmissionInput,
): Promise<GuessResponse> {
  const dateStr = input.puzzleDate ?? formatUtcDate(new Date());
  const puzzle = await resolveDailyPuzzleWithMovie(dateStr);

  const guessedMovie = await db.movie.findUnique({
    where: { id: input.movieId },
  });

  if (!guessedMovie) {
    throw new HttpError(
      404,
      "MOVIE_NOT_FOUND",
      `No movie found with id '${input.movieId}'`,
    );
  }

  const guessDto = toMovieDto(guessedMovie);
  const targetDto = toMovieDto(puzzle.movie);
  const evaluation = evaluateGuess(guessDto, targetDto);

  const won = evaluation.isCorrect;
  const isGameOver = won || input.guessNumber >= MAX_GUESSES;

  if (isGameOver) {
    await db.dailyPuzzle.update({
      where: { id: puzzle.id },
      data: {
        plays: { increment: 1 },
        wins: won ? { increment: 1 } : undefined,
        totalGuesses: won ? { increment: input.guessNumber } : undefined,
      },
    });
  }

  return {
    puzzleNumber: puzzle.puzzleNumber,
    date: formatUtcDate(puzzle.date),
    guessNumber: input.guessNumber,
    maxGuesses: MAX_GUESSES,
    won,
    isGameOver,
    evaluation,
    answer: isGameOver ? targetDto : undefined,
  };
}
