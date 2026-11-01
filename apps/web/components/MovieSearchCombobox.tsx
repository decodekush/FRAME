"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, Loader2, Search, Sparkles, X } from "lucide-react";
import type { MovieSearchItem } from "@repo/shared";
import type { SearchResultSource } from "../hooks/useDebouncedMovieSearch";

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
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-slate-200"
        >
          Search a movie title to guess
        </label>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          {sourceBadge && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900/90 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300"
              data-testid="search-source-badge"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {sourceBadge}
            </span>
          )}
          <span className="hidden sm:inline" id={hintId}>
            Press <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">/</kbd> to focus
          </span>
        </div>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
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
              : "Type a movie (e.g., Interstellar, Parasite, Toy Story)..."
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
          className="w-full rounded-xl border border-slate-700 bg-[#111827] py-3.5 pl-11 pr-11 text-base text-slate-50 placeholder:text-slate-400 shadow-lg transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {(isLoading || isSubmitting) && (
            <Loader2
              className="h-4 w-4 animate-spin text-amber-300"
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
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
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
        <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-xl border border-slate-700 bg-[#111827] shadow-2xl">
          {results.length > 0 ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2 text-xs text-slate-400">
                <span>
                  Showing {results.length} of{" "}
                  <strong className="font-semibold text-slate-200">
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
                className="max-h-72 divide-y divide-slate-800/70 overflow-y-auto"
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
                          ? "cursor-not-allowed bg-slate-900/60 opacity-55"
                          : isSelected
                            ? "bg-amber-400/15 text-slate-50"
                            : "text-slate-200 hover:bg-slate-800/70"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold text-slate-50">
                            {movie.title}
                          </span>
                          <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-300">
                            {movie.releaseYear}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {movie.director} · {movie.genres.slice(0, 3).join(", ")} ·{" "}
                          {movie.contentRating}
                        </p>
                      </div>

                      {alreadyGuessed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Guessed
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs font-medium text-amber-300">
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
              className="px-4 py-6 text-center text-sm text-slate-400"
            >
              No matching movies found for &ldquo;{trimmed}&rdquo;.
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
