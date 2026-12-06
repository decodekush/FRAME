import {
  LAUNCH_DATE_UTC,
  formatUtcDate,
  parseUtcDate,
} from "./game-engine.js";
import type { BadgeDto, MovieDto, PuzzleHint } from "./types.js";

export const COINS_PER_WIN = 10;
export const MISSED_DAY_UNLOCK_COST = 70;
export const MAX_HINTS = 3;

export const MILESTONE_DEFINITIONS = [
  {
    days: 30,
    badgeCode: "STREAK_30",
    label: "30-Day Cinephile",
    description: "Solve 30 daily movie puzzles.",
  },
  {
    days: 50,
    badgeCode: "STREAK_50",
    label: "50-Day Critic",
    description: "Solve 50 daily movie puzzles.",
  },
  {
    days: 100,
    badgeCode: "STREAK_100",
    label: "100-Day Auteur",
    description: "Solve 100 daily movie puzzles.",
  },
  {
    days: 200,
    badgeCode: "STREAK_200",
    label: "200-Day Archivist",
    description: "Solve 200 daily movie puzzles.",
  },
  {
    days: 300,
    badgeCode: "STREAK_300",
    label: "300-Day Luminary",
    description: "Solve 300 daily movie puzzles.",
  },
  {
    days: 365,
    badgeCode: "STREAK_365",
    label: "365-Day Legend",
    description: "Solve 365 daily movie puzzles.",
  },
] as const;

export interface ScoreCalculationInput {
  guessesUsed: number;
  hintsUsed: number;
  currentStreakBeforeSolve: number;
  isMissedDayRecovery: boolean;
}

export interface ScoreBreakdown {
  totalScore: number;
  basePoints: number;
  guessPenalty: number;
  hintPenalty: number;
  streakBonus: number;
  recoveryFactor: number;
}

/**
 * Multi-factor Frames scoring algorithm:
 * - Rewards solving in fewer guesses (-75 pts per extra guess)
 * - Strongly rewards solving with fewer hints (escalating penalty: 0, -120, -280, -480)
 * - Grants bounded daily streak consistency bonus (+5 pts per streak day, capped at +150)
 * - Applies 0.85x multiplier when recovering a missed calendar day via 70-coin unlock
 */
export function computePuzzleScore(
  input: ScoreCalculationInput,
): ScoreBreakdown {
  const guesses = Math.max(1, input.guessesUsed);
  const hints = Math.max(0, Math.min(MAX_HINTS, input.hintsUsed));
  const basePoints = 1000;
  const guessPenalty = (guesses - 1) * 75;
  const hintPenalty =
    hints === 0 ? 0 : hints * 120 + hints * (hints - 1) * 20;
  const streakBonus =
    Math.min(Math.max(input.currentStreakBeforeSolve, 0), 30) * 5;
  const raw = Math.max(
    100,
    basePoints - guessPenalty - hintPenalty + streakBonus,
  );
  const recoveryFactor = input.isMissedDayRecovery ? 0.85 : 1;

  return {
    totalScore: Math.round(raw * recoveryFactor),
    basePoints,
    guessPenalty,
    hintPenalty,
    streakBonus,
    recoveryFactor,
  };
}

/**
 * Recomputes current active streak, maximum streak, and last solved date
 * deterministically from all completed puzzle UTC dates.
 */
export function recomputeStreaks(
  solvedDateStrings: readonly string[],
  todayDateStr: string,
): {
  currentStreak: number;
  maxStreak: number;
  lastSolvedDate: string | null;
} {
  const uniqueSorted = Array.from(new Set(solvedDateStrings)).sort();
  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, maxStreak: 0, lastSolvedDate: null };
  }

  let maxStreak = 1;
  let running = 1;

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const prevMs = parseUtcDate(uniqueSorted[i - 1]!).getTime();
    const currMs = parseUtcDate(uniqueSorted[i]!).getTime();
    if (currMs - prevMs === 86_400_000) {
      running += 1;
      if (running > maxStreak) maxStreak = running;
    } else {
      running = 1;
    }
  }

  const solvedSet = new Set(uniqueSorted);
  const todayMs = parseUtcDate(todayDateStr).getTime();
  const yesterdayStr = formatUtcDate(new Date(todayMs - 86_400_000));

  let anchorStr: string | null = null;
  if (solvedSet.has(todayDateStr)) {
    anchorStr = todayDateStr;
  } else if (solvedSet.has(yesterdayStr)) {
    anchorStr = yesterdayStr;
  }

  let currentStreak = 0;
  if (anchorStr) {
    let cursorMs = parseUtcDate(anchorStr).getTime();
    while (solvedSet.has(formatUtcDate(new Date(cursorMs)))) {
      currentStreak += 1;
      cursorMs -= 86_400_000;
    }
  }

  return {
    currentStreak,
    maxStreak,
    lastSolvedDate: uniqueSorted[uniqueSorted.length - 1] ?? null,
  };
}

export function getMonthPuzzleDates(
  year: number,
  month: number,
  todayDateStr: string,
): { eligibleDates: string[]; daysInMonth: number } {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const eligibleDates: string[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (dStr >= LAUNCH_DATE_UTC && dStr <= todayDateStr) {
      eligibleDates.push(dStr);
    }
  }

  return { eligibleDates, daysInMonth };
}

/**
 * Evaluates milestone badges (30/50/100/200/300/365 days) and monthly perfection badges.
 */
export function evaluateBadges(
  solvedDateStrings: readonly string[],
  existingEarnedMap: ReadonlyMap<string, string>,
  todayDateStr: string,
): BadgeDto[] {
  const solvedSet = new Set(solvedDateStrings);
  const totalSolved = solvedSet.size;
  const badges: BadgeDto[] = [];

  for (const milestone of MILESTONE_DEFINITIONS) {
    const unlocked =
      totalSolved >= milestone.days ||
      existingEarnedMap.has(milestone.badgeCode);
    badges.push({
      badgeCode: milestone.badgeCode,
      label: milestone.label,
      category: "milestone",
      description: milestone.description,
      earnedAt: existingEarnedMap.get(milestone.badgeCode) ?? null,
      unlocked,
      progress: Math.min(totalSolved, milestone.days),
      target: milestone.days,
    });
  }

  // Monthly perfection badge for the current month (and any earned prior months)
  const [todayYearStr, todayMonthStr] = todayDateStr.split("-");
  const currentYear = Number(todayYearStr);
  const currentMonth = Number(todayMonthStr);
  const launchDate = parseUtcDate(LAUNCH_DATE_UTC);
  const launchYear = launchDate.getUTCFullYear();
  const launchMonth = launchDate.getUTCMonth() + 1;

  let y = launchYear;
  let m = launchMonth;
  while (y < currentYear || (y === currentYear && m <= currentMonth)) {
    const code = `MONTH_${y}_${String(m).padStart(2, "0")}`;
    const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const { eligibleDates } = getMonthPuzzleDates(y, m, todayDateStr);
    const solvedInMonth = eligibleDates.filter((d) => solvedSet.has(d)).length;
    const isMonthComplete =
      y < currentYear ||
      m < currentMonth ||
      Number(todayDateStr.slice(8, 10)) === daysInMonth;
    const fullMonthSolved =
      eligibleDates.length > 0 &&
      solvedInMonth === eligibleDates.length &&
      isMonthComplete;

    badges.push({
      badgeCode: code,
      label: `${monthName} Perfect`,
      category: "monthly",
      description: `Solve every puzzle day in ${monthName}.`,
      earnedAt: existingEarnedMap.get(code) ?? null,
      unlocked: fullMonthSolved || existingEarnedMap.has(code),
      progress: solvedInMonth,
      target: eligibleDates.length || daysInMonth,
    });

    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }

  return badges;
}

/**
 * Generates deterministic non-spoilery progressive hints for a target movie.
 */
export function buildMovieHints(movie: MovieDto, upToLevel: number): PuzzleHint[] {
  const decade = `${Math.floor(movie.releaseYear / 10) * 10}s`;
  const leadActor = movie.topCast[0] ?? "Ensemble cast";
  const words = movie.title.trim().split(/\s+/);
  const firstLetter = movie.title.trim().charAt(0).toUpperCase();

  const allHints: PuzzleHint[] = [
    {
      level: 1,
      label: "Era & Industry",
      text: `${decade} ${movie.industry} film (${movie.genres[0] ?? "Cinema"})`,
    },
    {
      level: 2,
      label: "Lead Billing",
      text: `Starring ${leadActor}`,
    },
    {
      level: 3,
      label: "Title Clue",
      text: `${words.length} ${words.length === 1 ? "word" : "words"} · Starts with "${firstLetter}"`,
    },
  ];

  return allHints.slice(0, Math.max(0, Math.min(MAX_HINTS, upToLevel)));
}
