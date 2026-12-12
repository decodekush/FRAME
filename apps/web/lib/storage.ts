import {
  MAX_GUESSES,
  type GuessEvaluation,
  type MovieDto,
  type PuzzleHint,
} from "@repo/shared";

export interface StoredGameState {
  version: 1;
  date: string;
  puzzleNumber: number;
  evaluations: GuessEvaluation[];
  won: boolean;
  isGameOver: boolean;
  answer?: MovieDto;
  hintsUsed?: number;
  revealedHints?: PuzzleHint[];
}

export interface PlayerStatistics {
  version: 1;
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  lastCompletedDate: string | null;
  guessDistribution: Record<number, number>;
}

const GAME_KEY_PREFIX = "frames:game:v1:";
const STATS_KEY = "frames:stats:v1";

function createDefaultStats(): PlayerStatistics {
  const dist: Record<number, number> = {};
  for (let i = 1; i <= MAX_GUESSES; i += 1) {
    dist[i] = 0;
  }
  return {
    version: 1,
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastCompletedDate: null,
    guessDistribution: dist,
  };
}

export function loadStoredGame(date: string): StoredGameState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${GAME_KEY_PREFIX}${date}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredGameState;
    if (
      parsed &&
      parsed.version === 1 &&
      parsed.date === date &&
      Array.isArray(parsed.evaluations)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredGame(state: StoredGameState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${GAME_KEY_PREFIX}${state.date}`,
      JSON.stringify(state),
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadPlayerStats(): PlayerStatistics {
  if (typeof window === "undefined") return createDefaultStats();
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return createDefaultStats();
    const parsed = JSON.parse(raw) as PlayerStatistics;
    if (parsed && parsed.version === 1 && typeof parsed.gamesPlayed === "number") {
      return {
        ...createDefaultStats(),
        ...parsed,
        guessDistribution: {
          ...createDefaultStats().guessDistribution,
          ...(parsed.guessDistribution ?? {}),
        },
      };
    }
    return createDefaultStats();
  } catch {
    return createDefaultStats();
  }
}

function isNextConsecutiveDay(prevDate: string | null, nextDate: string): boolean {
  if (!prevDate) return false;
  const prevMs = Date.parse(`${prevDate}T00:00:00.000Z`);
  const nextMs = Date.parse(`${nextDate}T00:00:00.000Z`);
  return nextMs - prevMs === 86_400_000;
}

export function recordCompletedGame(
  date: string,
  won: boolean,
  guessCount: number,
  isDailyToday: boolean,
): PlayerStatistics {
  const current = loadPlayerStats();
  if (current.lastCompletedDate === date) {
    return current;
  }

  const next: PlayerStatistics = {
    ...current,
    gamesPlayed: current.gamesPlayed + 1,
    gamesWon: current.gamesWon + (won ? 1 : 0),
    currentStreak: current.currentStreak,
    maxStreak: current.maxStreak,
    lastCompletedDate: date,
    guessDistribution: { ...current.guessDistribution },
  };

  if (won) {
    const clampedGuess = Math.min(Math.max(guessCount, 1), MAX_GUESSES);
    next.guessDistribution[clampedGuess] =
      (next.guessDistribution[clampedGuess] ?? 0) + 1;

    if (isDailyToday) {
      next.currentStreak = isNextConsecutiveDay(current.lastCompletedDate, date)
        ? current.currentStreak + 1
        : Math.max(1, current.currentStreak === 0 ? 1 : current.currentStreak + 1);
      if (
        current.lastCompletedDate &&
        !isNextConsecutiveDay(current.lastCompletedDate, date)
      ) {
        next.currentStreak = 1;
      }
      next.maxStreak = Math.max(next.maxStreak, next.currentStreak);
    }
  } else if (isDailyToday) {
    next.currentStreak = 0;
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  return next;
}
