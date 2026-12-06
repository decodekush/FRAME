export type AttributeKey =
  | "releaseYear"
  | "genres"
  | "boxOffice"
  | "contentRating"
  | "criticsScore"
  | "studio"
  | "director"
  | "topCast";

export type AttributeStatus = "exact" | "close" | "miss";

export type DirectionHint = "higher" | "lower" | "none";

export type AuthProvider = "google" | "github";

export interface MovieDto {
  id: string;
  title: string;
  normalizedTitle: string;
  industry: string;
  posterUrl: string;
  genres: string[];
  releaseYear: number;
  boxOffice: number;
  contentRating: string;
  criticsScore: number;
  studio: string;
  topCast: string[];
  director: string;
  runtimeMinutes?: number | null;
  popularity?: number;
}

export interface MovieSearchItem {
  id: string;
  title: string;
  normalizedTitle: string;
  industry: string;
  posterUrl: string;
  releaseYear: number;
  director: string;
  genres: string[];
  contentRating: string;
  popularity?: number;
}

export interface AttributeComparison {
  key: AttributeKey;
  label: string;
  guessValue: string | number | string[];
  displayValue: string;
  status: AttributeStatus;
  direction: DirectionHint;
  matchedItems?: string[];
  detail?: string;
}

export interface GuessEvaluation {
  movie: MovieDto;
  attributes: AttributeComparison[];
  isCorrect: boolean;
  evaluatedAt: string;
}

export interface DailyPuzzleStats {
  plays: number;
  wins: number;
  winRate: number;
  avgGuesses: number;
}

export interface DailyPuzzleSummary {
  puzzleNumber: number;
  date: string;
  maxGuesses: number;
  attributeCount: number;
  totalCatalogCount: number;
  stats: DailyPuzzleStats;
}

export interface ArchivePuzzleItem {
  puzzleNumber: number;
  date: string;
  plays: number;
  wins: number;
  winRate: number;
}

export interface ArchivePuzzleResponse {
  page: number;
  pageSize: number;
  total: number;
  items: ArchivePuzzleItem[];
}

export interface SearchResponse {
  query: string;
  normalizedQuery: string;
  count: number;
  totalMatches: number;
  latencyMs: number;
  results: MovieSearchItem[];
}

export interface PuzzleHint {
  level: 1 | 2 | 3;
  label: string;
  text: string;
}

export interface PuzzleHintResponse {
  date: string;
  hintsUsed: number;
  maxHints: number;
  hints: PuzzleHint[];
}

export interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  username: string;
  avatarUrl: string;
  providers: AuthProvider[];
  coins: number;
  currentStreak: number;
  maxStreak: number;
  totalScore: number;
  totalWins: number;
  totalPlayed: number;
  lastSolvedDate: string | null;
}

export interface BadgeDto {
  badgeCode: string;
  label: string;
  category: "monthly" | "milestone";
  description: string;
  earnedAt: string | null;
  unlocked: boolean;
  progress: number;
  target: number;
}

export type CalendarDayStatus =
  | "solved"
  | "missed"
  | "unlocked"
  | "today_unsolved"
  | "today_solved"
  | "future"
  | "locked";

export interface CalendarDayItem {
  date: string;
  puzzleNumber: number | null;
  status: CalendarDayStatus;
  guessesUsed?: number;
  hintsUsed?: number;
  scoreEarned?: number;
  canUnlockWithCoins: boolean;
  unlockCost: number;
}

export interface CalendarMonthResponse {
  year: number;
  month: number;
  daysInMonth: number;
  solvedCount: number;
  eligibleCount: number;
  monthBadgeEarned: boolean;
  days: CalendarDayItem[];
}

export interface UserPuzzleAttemptDto {
  date: string;
  status: "unstarted" | "in_progress" | "won" | "lost";
  guessesUsed: number;
  hintsUsed: number;
  isMissedDayUnlock: boolean;
  evaluations: GuessEvaluation[];
  revealedHints: PuzzleHint[];
  answer?: MovieDto;
  scoreEarned: number;
  coinsEarned: number;
}

export interface UserDashboardResponse {
  user: AuthUserDto;
  todayDate: string;
  activeAttempt: UserPuzzleAttemptDto;
  badges: BadgeDto[];
  calendar: CalendarMonthResponse;
  rank: number | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  username: string;
  avatarUrl: string;
  totalScore: number;
  totalWins: number;
  currentStreak: number;
  maxStreak: number;
  avgHintsUsed: number;
  avgGuesses: number;
  badgeCount: number;
  topBadgeLabel: string | null;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  currentUserRank: number | null;
  totalPlayers: number;
  scoringFormulaSummary: string;
}

export interface GuessResponse {
  puzzleNumber: number;
  date: string;
  guessNumber: number;
  maxGuesses: number;
  won: boolean;
  isGameOver: boolean;
  evaluation: GuessEvaluation;
  answer?: MovieDto;
  shareGrid?: string;
  hintsUsed?: number;
  scoreEarned?: number;
  coinsEarned?: number;
  userStats?: Pick<
    AuthUserDto,
    "coins" | "currentStreak" | "maxStreak" | "totalScore" | "totalWins"
  >;
  newlyEarnedBadges?: BadgeDto[];
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  requestId?: string;
}

export interface DeducedClues {
  exactYear: number | null;
  yearMin: number | null;
  yearMax: number | null;
  exactRating: string | null;
  boxOfficeMin: number | null;
  boxOfficeMax: number | null;
  exactBoxOffice: number | null;
  criticsMin: number | null;
  criticsMax: number | null;
  exactCritics: number | null;
  exactStudio: string | null;
  exactDirector: string | null;
  matchedGenres: string[];
  eliminatedGenres: string[];
  matchedCast: string[];
}
