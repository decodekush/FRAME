import { db, toMovieDto } from "@repo/db";
import {
  LAUNCH_DATE_UTC,
  MISSED_DAY_UNLOCK_COST,
  buildMovieHints,
  computePuzzleNumber,
  evaluateBadges,
  evaluateGuess,
  formatUtcDate,
  getMonthPuzzleDates,
  parseUtcDate,
  type CalendarDayItem,
  type CalendarMonthResponse,
  type GuessEvaluation,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type UserDashboardResponse,
  type UserPuzzleAttemptDto,
} from "@repo/shared";
import { HttpError } from "../middleware/requestContext.js";
import { toAuthUserDto } from "./authService.js";
import { resolveDailyPuzzleWithMovie } from "./puzzleService.js";

export async function getCalendarMonth(
  userId: string,
  requestedYear?: number,
  requestedMonth?: number,
): Promise<CalendarMonthResponse> {
  const todayStr = formatUtcDate(new Date());
  const nowDate = parseUtcDate(todayStr);
  const year = requestedYear ?? nowDate.getUTCFullYear();
  const month = requestedMonth ?? nowDate.getUTCMonth() + 1;

  const startStr = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const endStr = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const [attempts, badges] = await Promise.all([
    db.puzzleAttempt.findMany({
      where: {
        userId,
        puzzleDate: {
          gte: parseUtcDate(startStr),
          lte: parseUtcDate(endStr),
        },
      },
      include: {
        puzzle: { select: { puzzleNumber: true } },
      },
    }),
    db.userBadge.findMany({
      where: { userId },
      select: { badgeCode: true },
    }),
  ]);

  const attemptByDate = new Map(
    attempts.map((a) => [formatUtcDate(a.puzzleDate), a]),
  );
  const badgeCodeSet = new Set(badges.map((b) => b.badgeCode));
  const { eligibleDates } = getMonthPuzzleDates(year, month, todayStr);
  const eligibleSet = new Set(eligibleDates);

  const days: CalendarDayItem[] = [];
  let solvedCount = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const attempt = attemptByDate.get(dateStr);

    if (dateStr > todayStr) {
      days.push({
        date: dateStr,
        puzzleNumber: null,
        status: "future",
        canUnlockWithCoins: false,
        unlockCost: MISSED_DAY_UNLOCK_COST,
      });
      continue;
    }

    if (dateStr < LAUNCH_DATE_UTC) {
      days.push({
        date: dateStr,
        puzzleNumber: null,
        status: "locked",
        canUnlockWithCoins: false,
        unlockCost: MISSED_DAY_UNLOCK_COST,
      });
      continue;
    }

    const puzzleNumber =
      attempt?.puzzle.puzzleNumber ?? computePuzzleNumber(dateStr);

    if (attempt?.status === "won") {
      solvedCount += 1;
      days.push({
        date: dateStr,
        puzzleNumber,
        status: dateStr === todayStr ? "today_solved" : "solved",
        guessesUsed: attempt.guessesUsed,
        hintsUsed: attempt.hintsUsed,
        scoreEarned: attempt.scoreEarned,
        canUnlockWithCoins: false,
        unlockCost: MISSED_DAY_UNLOCK_COST,
      });
      continue;
    }

    if (dateStr === todayStr) {
      days.push({
        date: dateStr,
        puzzleNumber,
        status: attempt?.status === "lost" ? "missed" : "today_unsolved",
        guessesUsed: attempt?.guessesUsed ?? 0,
        hintsUsed: attempt?.hintsUsed ?? 0,
        canUnlockWithCoins: false,
        unlockCost: MISSED_DAY_UNLOCK_COST,
      });
      continue;
    }

    if (attempt?.status === "in_progress") {
      days.push({
        date: dateStr,
        puzzleNumber,
        status: "unlocked",
        guessesUsed: attempt.guessesUsed,
        hintsUsed: attempt.hintsUsed,
        canUnlockWithCoins: false,
        unlockCost: MISSED_DAY_UNLOCK_COST,
      });
      continue;
    }

    // Missed past day (either no attempt or lost)
    days.push({
      date: dateStr,
      puzzleNumber,
      status: "missed",
      guessesUsed: attempt?.guessesUsed,
      canUnlockWithCoins: !attempt && eligibleSet.has(dateStr),
      unlockCost: MISSED_DAY_UNLOCK_COST,
    });
  }

  const monthBadgeCode = `MONTH_${year}_${String(month).padStart(2, "0")}`;

  return {
    year,
    month,
    daysInMonth,
    solvedCount,
    eligibleCount: eligibleDates.length,
    monthBadgeEarned: badgeCodeSet.has(monthBadgeCode),
    days,
  };
}

export async function unlockMissedDay(
  userId: string,
  dateStr: string,
): Promise<{ date: string; puzzleNumber: number; remainingCoins: number }> {
  const todayStr = formatUtcDate(new Date());

  if (dateStr >= todayStr) {
    throw new HttpError(
      400,
      "INVALID_UNLOCK_DATE",
      "Only missed past days can be unlocked with coins.",
    );
  }
  if (dateStr < LAUNCH_DATE_UTC) {
    throw new HttpError(
      400,
      "DATE_BEFORE_LAUNCH",
      `Puzzles start from launch date ${LAUNCH_DATE_UTC}.`,
    );
  }

  const puzzle = await resolveDailyPuzzleWithMovie(dateStr);
  const parsedDate = parseUtcDate(dateStr);

  return db.$transaction(async (tx) => {
    const existing = await tx.puzzleAttempt.findUnique({
      where: {
        userId_puzzleDate: { userId, puzzleDate: parsedDate },
      },
    });

    if (existing) {
      if (existing.status === "won" || existing.status === "lost") {
        throw new HttpError(
          409,
          "ALREADY_COMPLETED",
          "This day has already been played.",
        );
      }
      const currentUser = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { coins: true },
      });
      return {
        date: dateStr,
        puzzleNumber: puzzle.puzzleNumber,
        remainingCoins: currentUser.coins,
      };
    }

    const debited = await tx.user.updateMany({
      where: {
        id: userId,
        coins: { gte: MISSED_DAY_UNLOCK_COST },
      },
      data: {
        coins: { decrement: MISSED_DAY_UNLOCK_COST },
      },
    });

    if (debited.count === 0) {
      throw new HttpError(
        400,
        "INSUFFICIENT_COINS",
        `You need ${MISSED_DAY_UNLOCK_COST} coins to unlock a missed day.`,
      );
    }

    await tx.puzzleAttempt.create({
      data: {
        userId,
        puzzleId: puzzle.id,
        puzzleDate: parsedDate,
        guessMovieIds: [],
        status: "in_progress",
        isMissedDayUnlock: true,
      },
    });

    const updatedUser = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { coins: true },
    });

    return {
      date: dateStr,
      puzzleNumber: puzzle.puzzleNumber,
      remainingCoins: updatedUser.coins,
    };
  });
}

export async function getActiveAttemptForUser(
  userId: string,
  dateStr: string,
): Promise<UserPuzzleAttemptDto> {
  const puzzle = await resolveDailyPuzzleWithMovie(dateStr);
  const targetDto = toMovieDto(puzzle.movie);
  const attempt = await db.puzzleAttempt.findUnique({
    where: {
      userId_puzzleDate: { userId, puzzleDate: parseUtcDate(dateStr) },
    },
  });

  if (!attempt) {
    return {
      date: dateStr,
      status: "unstarted",
      guessesUsed: 0,
      hintsUsed: 0,
      isMissedDayUnlock: false,
      evaluations: [],
      revealedHints: [],
      scoreEarned: 0,
      coinsEarned: 0,
    };
  }

  const guessMovies =
    attempt.guessMovieIds.length > 0
      ? await db.movie.findMany({
          where: { id: { in: attempt.guessMovieIds } },
        })
      : [];
  const byId = new Map(guessMovies.map((m) => [m.id, toMovieDto(m)]));
  const evaluations: GuessEvaluation[] = [];

  for (const id of attempt.guessMovieIds) {
    const g = byId.get(id);
    if (g) {
      evaluations.push(evaluateGuess(g, targetDto));
    }
  }

  const isFinished = attempt.status === "won" || attempt.status === "lost";

  return {
    date: dateStr,
    status: attempt.status as UserPuzzleAttemptDto["status"],
    guessesUsed: attempt.guessesUsed,
    hintsUsed: attempt.hintsUsed,
    isMissedDayUnlock: attempt.isMissedDayUnlock,
    evaluations,
    revealedHints: buildMovieHints(targetDto, attempt.hintsUsed),
    answer: isFinished ? targetDto : undefined,
    scoreEarned: attempt.scoreEarned,
    coinsEarned: attempt.coinsEarned,
  };
}

export async function getLeaderboard(
  currentUserId?: string | null,
): Promise<LeaderboardResponse> {
  const users = await db.user.findMany({
    where: { totalWins: { gt: 0 } },
    include: {
      attempts: {
        where: { status: "won" },
        select: { guessesUsed: true, hintsUsed: true },
      },
      badges: {
        orderBy: { earnedAt: "desc" },
        select: { label: true },
      },
    },
  });

  const ranked = users
    .map((user) => {
      const wonCount = user.attempts.length || user.totalWins;
      const sumHints = user.attempts.reduce((acc, a) => acc + a.hintsUsed, 0);
      const sumGuesses = user.attempts.reduce(
        (acc, a) => acc + a.guessesUsed,
        0,
      );
      const avgHintsUsed =
        wonCount === 0 ? 0 : Number((sumHints / wonCount).toFixed(2));
      const avgGuesses =
        wonCount === 0 ? 0 : Number((sumGuesses / wonCount).toFixed(2));

      return {
        userId: user.id,
        name: user.name ?? user.username ?? "Player",
        username: user.username ?? user.email.split("@")[0] ?? "player",
        avatarUrl:
          user.avatarUrl ??
          `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(user.name ?? user.email)}`,
        totalScore: user.totalScore,
        totalWins: user.totalWins,
        currentStreak: user.currentStreak,
        maxStreak: user.maxStreak,
        avgHintsUsed,
        avgGuesses,
        badgeCount: user.badges.length,
        topBadgeLabel: user.badges[0]?.label ?? null,
      };
    })
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      // Primary tie-breaker: fewer hints wins!
      if (a.avgHintsUsed !== b.avgHintsUsed) {
        return a.avgHintsUsed - b.avgHintsUsed;
      }
      // Secondary tie-breaker: fewer guesses wins!
      if (a.avgGuesses !== b.avgGuesses) return a.avgGuesses - b.avgGuesses;
      if (b.currentStreak !== a.currentStreak) {
        return b.currentStreak - a.currentStreak;
      }
      return b.totalWins - a.totalWins;
    });

  let currentUserRank: number | null = null;
  const entries: LeaderboardEntry[] = ranked.map((item, idx) => {
    const rank = idx + 1;
    if (currentUserId && item.userId === currentUserId) {
      currentUserRank = rank;
    }
    return {
      rank,
      ...item,
    };
  });

  return {
    entries: entries.slice(0, 50),
    currentUserRank,
    totalPlayers: entries.length,
    scoringFormulaSummary:
      "Score = (1000 - 75*(guesses-1) - hintPenalty + streakBonus) × (0.85 if recovered). Ties break by lowest avg hints, then lowest avg guesses, then active streak.",
  };
}

export async function getUserDashboard(
  userId: string,
  requestedDate?: string,
): Promise<UserDashboardResponse> {
  const todayDate = formatUtcDate(new Date());
  const activeDate = requestedDate ?? todayDate;
  const parsedActive = parseUtcDate(activeDate);

  const [user, activeAttempt, wonRows, existingBadges, calendar, leaderboard] =
    await Promise.all([
      toAuthUserDto(userId),
      getActiveAttemptForUser(userId, activeDate),
      db.puzzleAttempt.findMany({
        where: { userId, status: "won" },
        select: { puzzleDate: true },
      }),
      db.userBadge.findMany({ where: { userId } }),
      getCalendarMonth(
        userId,
        parsedActive.getUTCFullYear(),
        parsedActive.getUTCMonth() + 1,
      ),
      getLeaderboard(userId),
    ]);

  if (!user) {
    throw new HttpError(404, "USER_NOT_FOUND", "Authenticated user not found");
  }

  const solvedDates = wonRows.map((r) => formatUtcDate(r.puzzleDate));
  const existingMap = new Map(
    existingBadges.map((b) => [b.badgeCode, b.earnedAt.toISOString()]),
  );
  const badges = evaluateBadges(solvedDates, existingMap, todayDate);

  return {
    user,
    todayDate,
    activeAttempt,
    badges,
    calendar,
    rank: leaderboard.currentUserRank,
  };
}
