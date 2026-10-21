import type {
  ApiErrorBody,
  ArchivePuzzleResponse,
  DailyPuzzleSummary,
  GuessResponse,
  GuessSubmissionInput,
  SearchResponse,
} from "@repo/shared";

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

export async function fetchArchivePuzzles(
  page = 1,
  pageSize = 14,
  signal?: AbortSignal,
): Promise<ArchivePuzzleResponse> {
  return requestJson<ArchivePuzzleResponse>(
    `/api/v1/puzzle/archive?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      signal,
    },
  );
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
