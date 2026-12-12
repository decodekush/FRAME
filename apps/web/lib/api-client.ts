import type {
  ApiErrorBody,
  AuthProvider,
  AuthUserDto,
  CalendarMonthResponse,
  DailyPuzzleSummary,
  GuessResponse,
  GuessSubmissionInput,
  LeaderboardResponse,
  PuzzleHintResponse,
  SearchResponse,
  UserDashboardResponse,
} from "@repo/shared";

export interface AuthMeResponse {
  user: AuthUserDto | null;
  oauthProviders: {
    googleConfigured: boolean;
    githubConfigured: boolean;
    devFallbackEnabled: boolean;
  };
}

export interface UnlockMissedDayResponse {
  date: string;
  puzzleNumber: number;
  remainingCoins: number;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return (
      process.env.API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:3001"
    ).replace(/\/$/, "");
  }
  return (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
}

function createLinkedAbortController(
  externalSignal?: AbortSignal,
  timeoutMs = 8000,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new DOMException("Request timed out", "TimeoutError"));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
}

async function requestJson<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { timeoutMs = 8000, signal: externalSignal, ...rest } = init;
  const linked = createLinkedAbortController(
    externalSignal ?? undefined,
    timeoutMs,
  );

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...rest,
      credentials: "include",
      signal: linked.signal,
      headers: {
        Accept: "application/json",
        ...(rest.body ? { "Content-Type": "application/json" } : {}),
        ...(rest.headers ?? {}),
      },
    });

    if (!response.ok) {
      let parsed: ApiErrorBody | null = null;
      try {
        parsed = (await response.json()) as ApiErrorBody;
      } catch {
        parsed = null;
      }
      throw new ApiClientError(
        response.status,
        parsed?.error?.code ?? "HTTP_ERROR",
        parsed?.error?.message ?? `Request failed with status ${response.status}`,
        parsed?.error?.details,
      );
    }

    return (await response.json()) as T;
  } finally {
    linked.cleanup();
  }
}

export async function fetchDailyPuzzle(
  date?: string,
  signal?: AbortSignal,
): Promise<DailyPuzzleSummary> {
  const params = date ? `?date=${encodeURIComponent(date)}` : "";
  return requestJson<DailyPuzzleSummary>(`/api/v1/puzzle/daily${params}`, {
    method: "GET",
    signal,
  });
}

export async function searchMovies(
  query: string,
  limit = 10,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  return requestJson<SearchResponse>(`/api/v1/movies/search?${params.toString()}`, {
    method: "GET",
    signal,
  });
}

export async function submitMovieGuess(
  payload: GuessSubmissionInput,
  signal?: AbortSignal,
): Promise<GuessResponse> {
  return requestJson<GuessResponse>("/api/v1/guesses", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export async function requestPuzzleHint(
  payload: { puzzleDate?: string; currentHintsUsed?: number },
  signal?: AbortSignal,
): Promise<PuzzleHintResponse> {
  return requestJson<PuzzleHintResponse>("/api/v1/puzzle/hint", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export async function fetchAuthMe(signal?: AbortSignal): Promise<AuthMeResponse> {
  return requestJson<AuthMeResponse>("/api/v1/auth/me", {
    method: "GET",
    signal,
  });
}

export async function devLogin(
  payload: { provider: AuthProvider; name?: string; email?: string },
  signal?: AbortSignal,
): Promise<{ user: AuthUserDto }> {
  return requestJson<{ user: AuthUserDto }>("/api/v1/auth/dev-login", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export async function logoutUser(signal?: AbortSignal): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>("/api/v1/auth/logout", {
    method: "POST",
    signal,
  });
}

export async function fetchUserDashboard(
  date?: string,
  signal?: AbortSignal,
): Promise<UserDashboardResponse> {
  const params = date ? `?date=${encodeURIComponent(date)}` : "";
  return requestJson<UserDashboardResponse>(`/api/v1/user/dashboard${params}`, {
    method: "GET",
    signal,
  });
}

export async function fetchCalendarMonth(
  year: number,
  month: number,
  signal?: AbortSignal,
): Promise<CalendarMonthResponse> {
  return requestJson<CalendarMonthResponse>(
    `/api/v1/user/calendar?year=${year}&month=${month}`,
    {
      method: "GET",
      signal,
    },
  );
}

export async function unlockMissedDayWithCoins(
  date: string,
  signal?: AbortSignal,
): Promise<UnlockMissedDayResponse> {
  return requestJson<UnlockMissedDayResponse>("/api/v1/calendar/unlock", {
    method: "POST",
    body: JSON.stringify({ date }),
    signal,
  });
}

export async function fetchLeaderboard(
  signal?: AbortSignal,
): Promise<LeaderboardResponse> {
  return requestJson<LeaderboardResponse>("/api/v1/leaderboard", {
    method: "GET",
    signal,
  });
}
