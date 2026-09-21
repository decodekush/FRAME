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

export interface MovieDto {
  id: string;
  title: string;
  normalizedTitle: string;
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
