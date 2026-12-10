import { db, toMovieDto, type Movie } from "@repo/db";
import {
  LAUNCH_DATE_UTC,
  MAX_GUESSES,
  MAX_HINTS,
  MISSED_DAY_UNLOCK_COST,
  COINS_PER_WIN,
  buildMovieHints,
  computePuzzleNumber,
  computePuzzleScore,
  evaluateBadges,
  evaluateGuess,
  formatUtcDate,
  isAllowedPuzzleDate,
  parseUtcDate,
  recomputeStreaks,
  type ArchivePuzzleResponse,
  type GuessEvaluation,
  type GuessResponse,
  type GuessSubmissionInput,
  type PuzzleHintResponse,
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
export async function resolveDailyPuzzleWithMovie(dateStr: string): Promise<{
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
) {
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

export async function requestHintForPuzzle(
  requestedDate?: string,
  userId?: string | null,
  guestHintCount?: number,
): Promise<PuzzleHintResponse> {
  const todayStr = formatUtcDate(new Date());
  const dateStr = requestedDate ?? todayStr;
  const puzzle = await resolveDailyPuzzleWithMovie(dateStr);
  const targetDto = toMovieDto(puzzle.movie);

  if (!userId) {
    if (dateStr !== todayStr) {
      throw new HttpError(
        403,
        "MISSED_DAY_LOCKED",
        "Sign in and unlock missed days with coins to play past puzzles.",
      );
    }
    const nextLevel = Math.min(
      MAX_HINTS,
      Math.max(1, (guestHintCount ?? 0) + 1),
    );
    return {
      date: dateStr,
      hintsUsed: nextLevel,
      maxHints: MAX_HINTS,
      hints: buildMovieHints(targetDto, nextLevel),
    };
  }

  const parsedDate = parseUtcDate(dateStr);
  const updatedHints = await db.$transaction(async (tx) => {
    let attempt = await tx.puzzleAttempt.findUnique({
      where: {
        userId_puzzleDate: { userId, puzzleDate: parsedDate },
      },
    });

    if (dateStr < todayStr && !attempt) {
      throw new HttpError(
        403,
        "MISSED_DAY_LOCKED",
        `Unlock ${dateStr} from your calendar for ${MISSED_DAY_UNLOCK_COST} coins first.`,
      );
    }

    if (!attempt) {
      attempt = await tx.puzzleAttempt.create({
        data: {
          userId,
          puzzleId: puzzle.id,
          puzzleDate: parsedDate,
          guessMovieIds: [],
          status: "in_progress",
        },
      });
    }

    if (attempt.status !== "in_progress") {
      return attempt.hintsUsed;
    }

    if (attempt.hintsUsed >= MAX_HINTS) {
      return MAX_HINTS;
    }

    const updated = await tx.puzzleAttempt.update({
      where: { id: attempt.id },
      data: { hintsUsed: { increment: 1 } },
      select: { hintsUsed: true },
    });
    return updated.hintsUsed;
  });

  return {
    date: dateStr,
    hintsUsed: updatedHints,
    maxHints: MAX_HINTS,
    hints: buildMovieHints(targetDto, updatedHints),
  };
}

export async function submitGuess(
  input: GuessSubmissionInput,
  userId?: string | null,
): Promise<GuessResponse> {
  const todayStr = formatUtcDate(new Date());
  const dateStr = input.puzzleDate ?? todayStr;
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
  const evaluation: GuessEvaluation = evaluateGuess(guessDto, targetDto);

  if (!userId) {
    if (dateStr !== todayStr) {
      throw new HttpError(
        403,
        "MISSED_DAY_LOCKED",
        "Only today's daily movie is available to play. Sign in and spend 70 coins on your calendar to solve a missed day.",
      );
    }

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

  // Authenticated authoritative persistence + coins + streaks + score + badges
  const parsedDate = parseUtcDate(dateStr);

  return db.$transaction(async (tx) => {
    let attempt = await tx.puzzleAttempt.findUnique({
      where: {
        userId_puzzleDate: { userId, puzzleDate: parsedDate },
      },
    });

    if (dateStr < todayStr && !attempt) {
      throw new HttpError(
        403,
        "MISSED_DAY_LOCKED",
        `Missed day ${dateStr} must be unlocked from your calendar for ${MISSED_DAY_UNLOCK_COST} coins before submitting guesses.`,
      );
    }

    if (attempt && (attempt.status === "won" || attempt.status === "lost")) {
      throw new HttpError(
        409,
        "ALREADY_COMPLETED",
        "You have already completed this daily puzzle.",
      );
    }

    if (attempt && attempt.guessMovieIds.includes(guessedMovie.id)) {
      throw new HttpError(
        400,
        "DUPLICATE_GUESS",
        "You already guessed this movie for today's puzzle.",
      );
    }

    if (!attempt) {
      attempt = await tx.puzzleAttempt.create({
        data: {
          userId,
          puzzleId: puzzle.id,
          puzzleDate: parsedDate,
          guessMovieIds: [],
          status: "in_progress",
          isMissedDayUnlock: dateStr < todayStr,
        },
      });
    }

    const nextGuessIds = [...attempt.guessMovieIds, guessedMovie.id];
    const nextGuessNumber = nextGuessIds.length;
    const won = evaluation.isCorrect;
    const isGameOver = won || nextGuessNumber >= MAX_GUESSES;

    if (won) {
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
      });

      const scoreBreakdown = computePuzzleScore({
        guessesUsed: nextGuessNumber,
        hintsUsed: attempt.hintsUsed,
        currentStreakBeforeSolve: user.currentStreak,
        isMissedDayRecovery: attempt.isMissedDayUnlock,
      });

      await tx.puzzleAttempt.update({
        where: { id: attempt.id },
        data: {
          guessesUsed: nextGuessNumber,
          guessMovieIds: nextGuessIds,
          status: "won",
          coinsEarned: COINS_PER_WIN,
          scoreEarned: scoreBreakdown.totalScore,
          completedAt: new Date(),
        },
      });

      const wonRows = await tx.puzzleAttempt.findMany({
        where: { userId, status: "won" },
        select: { puzzleDate: true },
      });
      const solvedDates = wonRows.map((r) => formatUtcDate(r.puzzleDate));
      const streaks = recomputeStreaks(solvedDates, todayStr);

      const existingBadges = await tx.userBadge.findMany({
        where: { userId },
      });
      const existingMap = new Map(
        existingBadges.map((b) => [b.badgeCode, b.earnedAt.toISOString()]),
      );
      const evaluatedBadges = evaluateBadges(
        solvedDates,
        existingMap,
        todayStr,
      );
      const newlyEarned = evaluatedBadges.filter(
        (b) => b.unlocked && !existingMap.has(b.badgeCode),
      );

      if (newlyEarned.length > 0) {
        await tx.userBadge.createMany({
          data: newlyEarned.map((b) => ({
            userId,
            badgeCode: b.badgeCode,
            label: b.label,
            category: b.category,
          })),
          skipDuplicates: true,
        });
      }

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          coins: { increment: COINS_PER_WIN },
          totalScore: { increment: scoreBreakdown.totalScore },
          totalWins: { increment: 1 },
          totalPlayed: { increment: 1 },
          currentStreak: streaks.currentStreak,
          maxStreak: streaks.maxStreak,
          lastSolvedDate: streaks.lastSolvedDate
            ? parseUtcDate(streaks.lastSolvedDate)
            : null,
        },
      });

      await tx.dailyPuzzle.update({
        where: { id: puzzle.id },
        data: {
          plays: { increment: 1 },
          wins: { increment: 1 },
          totalGuesses: { increment: nextGuessNumber },
        },
      });

      // Ensure month badge progress info aligns cleanly for response
      const nowIso = new Date().toISOString();
      return {
        puzzleNumber: puzzle.puzzleNumber,
        date: dateStr,
        guessNumber: nextGuessNumber,
        maxGuesses: MAX_GUESSES,
        won: true,
        isGameOver: true,
        evaluation,
        answer: targetDto,
        hintsUsed: attempt.hintsUsed,
        scoreEarned: scoreBreakdown.totalScore,
        coinsEarned: COINS_PER_WIN,
        userStats: {
          coins: updatedUser.coins,
          currentStreak: updatedUser.currentStreak,
          maxStreak: updatedUser.maxStreak,
          totalScore: updatedUser.totalScore,
          totalWins: updatedUser.totalWins,
        },
        newlyEarnedBadges: newlyEarned.map((b) => ({
          ...b,
          earnedAt: nowIso,
        })),
      };
    }

    if (isGameOver) {
      await tx.puzzleAttempt.update({
        where: { id: attempt.id },
        data: {
          guessesUsed: nextGuessNumber,
          guessMovieIds: nextGuessIds,
          status: "lost",
          completedAt: new Date(),
        },
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { totalPlayed: { increment: 1 } },
      });

      await tx.dailyPuzzle.update({
        where: { id: puzzle.id },
        data: { plays: { increment: 1 } },
      });

      return {
        puzzleNumber: puzzle.puzzleNumber,
        date: dateStr,
        guessNumber: nextGuessNumber,
        maxGuesses: MAX_GUESSES,
        won: false,
        isGameOver: true,
        evaluation,
        answer: targetDto,
        hintsUsed: attempt.hintsUsed,
        scoreEarned: 0,
        coinsEarned: 0,
        userStats: {
          coins: updatedUser.coins,
          currentStreak: updatedUser.currentStreak,
          maxStreak: updatedUser.maxStreak,
          totalScore: updatedUser.totalScore,
          totalWins: updatedUser.totalWins,
        },
      };
    }

    await tx.puzzleAttempt.update({
      where: { id: attempt.id },
      data: {
        guessesUsed: nextGuessNumber,
        guessMovieIds: nextGuessIds,
      },
    });

    return {
      puzzleNumber: puzzle.puzzleNumber,
      date: dateStr,
      guessNumber: nextGuessNumber,
      maxGuesses: MAX_GUESSES,
      won: false,
      isGameOver: false,
      evaluation,
      hintsUsed: attempt.hintsUsed,
    };
  });
}

export function getLaunchDateBounds(): { minDate: string } {
  return { minDate: LAUNCH_DATE_UTC };
}
