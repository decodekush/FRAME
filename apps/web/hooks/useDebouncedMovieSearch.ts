"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MovieSearchCache,
  normalizeSearchQuery,
  type MovieSearchItem,
  type SearchResponse,
  type SearchTelemetrySnapshot,
} from "@repo/shared";
import { searchMovies } from "../lib/api-client";

export type SearchResultSource =
  | "idle"
  | "exact-cache"
  | "prefix-cache"
  | "network";

export interface UseDebouncedMovieSearchOptions {
  debounceMs?: number;
  limit?: number;
  cacheCapacity?: number;
  ttlMs?: number;
  fetcher?: (
    query: string,
    limit: number,
    signal: AbortSignal,
  ) => Promise<SearchResponse>;
}

export interface UseDebouncedMovieSearchReturn {
  query: string;
  setQuery: (nextQuery: string) => void;
  clearSearch: () => void;
  resetTelemetry: () => void;
  results: MovieSearchItem[];
  totalMatches: number;
  isLoading: boolean;
  error: string | null;
  lastSource: SearchResultSource;
  lastLatencyMs: number | null;
  telemetry: SearchTelemetrySnapshot;
}

export function useDebouncedMovieSearch(
  options: UseDebouncedMovieSearchOptions = {},
): UseDebouncedMovieSearchReturn {
  const debounceMs = options.debounceMs ?? 180;
  const limit = options.limit ?? 10;
  const fetcher = options.fetcher ?? searchMovies;

  const [cache] = useState(
    () =>
      new MovieSearchCache({
        capacity: options.cacheCapacity ?? 250,
        ttlMs: options.ttlMs ?? 5 * 60 * 1000,
      }),
  );

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingTimerRef = useRef(false);

  const [query, setQueryState] = useState("");
  const [results, setResults] = useState<MovieSearchItem[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<SearchResultSource>("idle");
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<SearchTelemetrySnapshot>(() =>
    cache.getTelemetry(),
  );

  const syncTelemetry = useCallback(() => {
    setTelemetry(cache.getTelemetry());
  }, [cache]);

  const cancelInFlight = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      if (pendingTimerRef.current) {
        cache.recordDebouncedSkip();
        pendingTimerRef.current = false;
      }
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [cache]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
      abortRef.current?.abort();
    };
  }, []);

  const setQuery = useCallback(
    (nextQuery: string) => {
      setQueryState(nextQuery);
      setError(null);

      cancelInFlight();

      const normalized = normalizeSearchQuery(nextQuery);
      if (normalized.length === 0) {
        setResults([]);
        setTotalMatches(0);
        setIsLoading(false);
        setLastSource("idle");
        setLastLatencyMs(null);
        syncTelemetry();
        return;
      }

      cache.recordIntent();

      const cached = cache.resolve(nextQuery, limit);
      if (cached) {
        setResults(cached.results);
        setTotalMatches(cached.totalMatches);
        setIsLoading(false);
        setLastSource(cached.source);
        setLastLatencyMs(cached.source === "exact-cache" ? 0.1 : 0.2);
        syncTelemetry();
        return;
      }

      setIsLoading(true);
      pendingTimerRef.current = true;

      timerRef.current = setTimeout(async () => {
        pendingTimerRef.current = false;
        timerRef.current = null;

        const controller = new AbortController();
        abortRef.current = controller;

        const startedAt =
          typeof performance !== "undefined" ? performance.now() : Date.now();

        try {
          const response = await fetcher(
            nextQuery.trim(),
            limit,
            controller.signal,
          );
          if (controller.signal.aborted) return;

          const elapsedMs = Number(
            (
              (typeof performance !== "undefined"
                ? performance.now()
                : Date.now()) - startedAt
            ).toFixed(1),
          );
          const reportedLatency = response.latencyMs ?? elapsedMs;

          cache.store(nextQuery, response.results, response.totalMatches);
          cache.recordNetworkRequest(reportedLatency);

          setResults(response.results);
          setTotalMatches(response.totalMatches);
          setLastSource("network");
          setLastLatencyMs(reportedLatency);
          setIsLoading(false);
          syncTelemetry();
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          if (
            err &&
            typeof err === "object" &&
            "name" in err &&
            (err as { name?: string }).name === "AbortError"
          ) {
            return;
          }
          setIsLoading(false);
          setError(
            err instanceof Error
              ? err.message
              : "Failed to search movie catalog",
          );
          syncTelemetry();
        }
      }, debounceMs);

      syncTelemetry();
    },
    [cache, cancelInFlight, debounceMs, fetcher, limit, syncTelemetry],
  );

  const clearSearch = useCallback(() => {
    cancelInFlight();
    setQueryState("");
    setResults([]);
    setTotalMatches(0);
    setIsLoading(false);
    setError(null);
    setLastSource("idle");
    syncTelemetry();
  }, [cancelInFlight, syncTelemetry]);

  const resetTelemetry = useCallback(() => {
    cache.clear();
    syncTelemetry();
  }, [cache, syncTelemetry]);

  return {
    query,
    setQuery,
    clearSearch,
    resetTelemetry,
    results,
    totalMatches,
    isLoading,
    error,
    lastSource,
    lastLatencyMs,
    telemetry,
  };
}
