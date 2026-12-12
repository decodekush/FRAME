"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Loader2, Search, Sparkles, X } from "lucide-react";
import type { MovieSearchItem } from "@repo/shared";
import type { SearchResultSource } from "../hooks/useDebouncedMovieSearch";
import { MoviePoster } from "./MoviePoster";

interface MovieSearchComboboxProps {
  query: string;
  onQueryChange: (nextQuery: string) => void;
  onClear: () => void;
  results: MovieSearchItem[];
  totalMatches: number;
  isLoading: boolean;
  isSubmitting: boolean;
  disabled: boolean;
  error: string | null;
  lastSource: SearchResultSource;
  lastLatencyMs: number | null;
  guessedMovieIds: ReadonlySet<string>;
  onSelectMovie: (movie: MovieSearchItem) => void;
}

export function MovieSearchCombobox({
  query,
  onQueryChange,
  onClear,
  results,
  totalMatches,
  isLoading,
  isSubmitting,
  disabled,
  error,
  lastSource,
  lastLatencyMs,
  guessedMovieIds,
  onSelectMovie,
}: MovieSearchComboboxProps) {
  const inputId = useId();
  const listboxId = useId();
  const hintId = useId();

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmed = query.trim();
  const isOpen = isFocused && !disabled && trimmed.length > 0;
  const safeActiveIndex =
    results.length === 0
      ? -1
      : activeIndex < 0 || activeIndex >= results.length
        ? 0
        : activeIndex;

  // Global "/" keyboard shortcut to jump directly into search
  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (disabled || event.key !== "/") return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [disabled]);

  // Close listbox on outside pointer click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const submitOption = (movie: MovieSearchItem | undefined) => {
    if (!movie || isSubmitting || guessedMovieIds.has(movie.id)) return;
    onSelectMovie(movie);
    setIsFocused(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setIsFocused(false);
      setActiveIndex(-1);
      return;
    }

    if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setIsFocused(true);
      return;
    }

    if (results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 || prev >= results.length - 1 ? 0 : prev + 1,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 || prev >= results.length ? results.length - 1 : prev - 1,
      );
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(results.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const targetIndex = safeActiveIndex >= 0 ? safeActiveIndex : 0;
      submitOption(results[targetIndex]);
    }
  };

  const activeOptionId =
    isOpen && safeActiveIndex >= 0 && results[safeActiveIndex]
      ? `${listboxId}-option-${safeActiveIndex}`
      : undefined;

  const sourceBadge = (() => {
    if (isLoading) return "Searching catalog...";
    if (lastSource === "exact-cache") {
      return `LRU cache hit (${lastLatencyMs ?? 0.1}ms)`;
    }
    if (lastSource === "prefix-cache") {
      return `Prefix cache hit (${lastLatencyMs ?? 0.2}ms)`;
    }
    if (lastSource === "network" && lastLatencyMs !== null) {
      return `REST API (${lastLatencyMs}ms)`;
    }
    return null;
  })();

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
        >
          Search a movie title to guess
        </label>
        <div className="flex items-center gap-2 text-[11px] text-zinc-400">
          {sourceBadge && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-emerald-300"
              data-testid="search-source-badge"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {sourceBadge}
            </span>
          )}
          <span className="hidden sm:inline" id={hintId}>
            Press <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">/</kbd> to focus
          </span>
        </div>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400"
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          value={query}
          placeholder={
            disabled
              ? "Puzzle complete — review your results below"
              : "Search Hollywood & Bollywood (e.g., Interstellar, Dangal, 3 Idiots)..."
          }
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-describedby={hintId}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => {
            setIsFocused(true);
            setActiveIndex(0);
            onQueryChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-xl border border-zinc-700/80 bg-[#121215] py-3.5 pl-11 pr-11 text-[15px] text-zinc-50 placeholder:text-zinc-400 shadow-2xl shadow-black/60 transition focus:border-zinc-300 focus:ring-2 focus:ring-white/15 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {(isLoading || isSubmitting) && (
            <Loader2
              className="h-4 w-4 animate-spin text-zinc-200"
              aria-label="Loading search results"
            />
          )}
          {query.length > 0 && !disabled && (
            <button
              type="button"
              onClick={() => {
                onClear();
                inputRef.current?.focus();
              }}
              className="rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              aria-label="Clear search query"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Screen-reader announcement for search results */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {isOpen && !isLoading && !error
          ? results.length > 0
            ? `${results.length} of ${totalMatches} matching movies shown. Use arrow keys to navigate.`
            : `No movies found matching ${trimmed}.`
          : ""}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-300">
          {error}
        </p>
      )}

      {isOpen && (
        <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-zinc-800 bg-[#121215]/95 shadow-2xl backdrop-blur-xl">
          {results.length > 0 ? (
            <>
              <div className="flex items-center justify-between border-b border-zinc-800 px-3.5 py-2 text-[11px] text-zinc-400">
                <span>
                  Showing {results.length} of{" "}
                  <strong className="font-semibold text-zinc-200">
                    {totalMatches.toLocaleString()}
                  </strong>{" "}
                  matches
                </span>
                <span>Enter to submit</span>
              </div>
              <ul
                id={listboxId}
                role="listbox"
                aria-label="Matching movies"
                className="max-h-72 divide-y divide-zinc-800/80 overflow-y-auto"
              >
                {results.map((movie, index) => {
                  const isSelected = index === safeActiveIndex;
                  const alreadyGuessed = guessedMovieIds.has(movie.id);

                  return (
                    <li
                      key={movie.id}
                      id={`${listboxId}-option-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={alreadyGuessed}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        submitOption(movie);
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition ${
                        alreadyGuessed
                          ? "cursor-not-allowed bg-zinc-900/60 opacity-55"
                          : isSelected
                            ? "bg-zinc-800 text-white"
                            : "text-zinc-200 hover:bg-zinc-900"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <MoviePoster
                          movieId={movie.id}
                          title={movie.title}
                          posterUrl={movie.posterUrl}
                          industry={movie.industry}
                          size="xs"
                          decorative
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-zinc-50">
                              {movie.title}
                            </span>
                            <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-zinc-300">
                              {movie.releaseYear}
                            </span>
                            {movie.industry === "Bollywood" && (
                              <span className="shrink-0 rounded border border-rose-500/30 bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-200">
                                Bollywood
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-zinc-400">
                            {movie.director} · {movie.genres.slice(0, 3).join(", ")} ·{" "}
                            {movie.contentRating}
                          </p>
                        </div>
                      </div>

                      {alreadyGuessed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Guessed
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs font-medium text-zinc-300">
                          Select
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : !isLoading ? (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Matching movies"
              className="px-4 py-6 text-center text-sm text-zinc-400"
            >
              No matching movies found for &ldquo;{trimmed}&rdquo;.
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
