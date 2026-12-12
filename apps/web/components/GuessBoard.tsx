"use client";

import type { AttributeComparison, GuessEvaluation } from "@repo/shared";
import { MoviePoster } from "./MoviePoster";

interface GuessBoardProps {
  evaluations: readonly GuessEvaluation[];
  maxGuesses: number;
}

interface StatusPresentation {
  containerClass: string;
  badgeText: string;
  symbol: string;
  srDescription: string;
}

function getStatusPresentation(attr: AttributeComparison): StatusPresentation {
  const directionArrow =
    attr.direction === "higher"
      ? "↑"
      : attr.direction === "lower"
        ? "↓"
        : "";
  const directionWord =
    attr.direction === "higher"
      ? "Target is higher"
      : attr.direction === "lower"
        ? "Target is lower"
        : "";

  if (attr.status === "exact") {
    return {
      containerClass:
        "bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/35 text-emerald-100",
      badgeText: "Exact",
      symbol: "✓",
      srDescription: `${attr.label}: ${attr.displayValue}, exact match`,
    };
  }

  if (attr.status === "close") {
    const symbol = directionArrow || "~";
    const badgeText = directionArrow
      ? `Close ${directionArrow}`
      : attr.matchedItems && attr.matchedItems.length > 0
        ? `${attr.matchedItems.length} match`
        : "Close";
    return {
      containerClass:
        "bg-amber-500/12 ring-1 ring-inset ring-amber-400/30 text-amber-100",
      badgeText,
      symbol,
      srDescription: `${attr.label}: ${attr.displayValue}, close match. ${directionWord || attr.detail || ""}`.trim(),
    };
  }

  const symbol = directionArrow || "✕";
  const badgeText = directionArrow ? `Miss ${directionArrow}` : "Miss";
  return {
    containerClass: "bg-zinc-900/90 ring-1 ring-inset ring-zinc-800 text-zinc-200",
    badgeText,
    symbol,
    srDescription: `${attr.label}: ${attr.displayValue}, miss. ${directionWord}`.trim(),
  };
}

const COLUMN_HEADERS = [
  "Movie",
  "Year",
  "Genres",
  "Box Office",
  "Rating",
  "Score",
  "Studio",
  "Director",
  "Top Cast",
] as const;

export function GuessBoard({ evaluations, maxGuesses }: GuessBoardProps) {
  const orderedGuesses = [...evaluations].reverse();
  const remaining = Math.max(0, maxGuesses - evaluations.length);

  return (
    <section aria-labelledby="guess-board-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="guess-board-heading"
          className="text-xs font-semibold uppercase tracking-wider text-zinc-400"
        >
          Attribute Comparison
        </h2>
        <div className="flex items-center gap-3 text-[11px] text-zinc-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400/80"
              aria-hidden="true"
            />
            Exact
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-400/80"
              aria-hidden="true"
            />
            Close
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm bg-zinc-600"
              aria-hidden="true"
            />
            Miss
          </span>
          <span
            className="rounded-md bg-zinc-800/80 px-2 py-0.5 font-mono font-semibold tabular-nums text-zinc-100"
            data-testid="guess-counter"
          >
            {evaluations.length}/{maxGuesses}
          </span>
        </div>
      </div>

      {/* Slim 10-guess progress strip */}
      <div
        role="progressbar"
        aria-label="Guess progress"
        aria-valuemin={0}
        aria-valuemax={maxGuesses}
        aria-valuenow={evaluations.length}
        aria-valuetext={`${evaluations.length} of ${maxGuesses} guesses used, ${remaining} remaining`}
        className="grid grid-cols-10 gap-1"
      >
        {Array.from({ length: maxGuesses }).map((_, idx) => {
          const item = evaluations[idx];
          let barClass = "bg-zinc-800";
          if (item?.isCorrect) {
            barClass = "bg-emerald-400";
          } else if (item) {
            barClass = "bg-amber-400/80";
          }
          return (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${barClass}`}
            />
          );
        })}
      </div>

      {evaluations.length === 0 ? (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#121215]">
          <div className="hidden grid-cols-9 border-b border-zinc-800 bg-zinc-900/50 px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 md:grid">
            {COLUMN_HEADERS.map((col) => (
              <span key={col}>{col}</span>
            ))}
          </div>
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              Start guessing to uncover 8 cinema clues per turn
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Year · Genres · Box Office · Rating · Score · Studio · Director · Top Cast
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet semantic table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-zinc-800 bg-[#121215] shadow-2xl md:block">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Guessed movies compared against today&apos;s secret film
              </caption>
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/60 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {COLUMN_HEADERS.map((col) => (
                    <th key={col} scope="col" className="px-3 py-2.5">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {orderedGuesses.map((guess, rowIdx) => (
                  <tr
                    key={guess.movie.id}
                    className="transition hover:bg-zinc-900/40"
                  >
                    <th
                      scope="row"
                      className="max-w-[215px] px-3 py-3 font-semibold text-zinc-50"
                    >
                      <div className="flex items-center gap-2.5">
                        <MoviePoster
                          movieId={guess.movie.id}
                          title={guess.movie.title}
                          posterUrl={guess.movie.posterUrl}
                          industry={guess.movie.industry}
                          size="xs"
                          decorative
                        />
                        <div className="min-w-0">
                          <div className="truncate" title={guess.movie.title}>
                            {guess.movie.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] font-normal text-zinc-400">
                            <span>Guess #{evaluations.length - rowIdx}</span>
                            {guess.movie.industry === "Bollywood" && (
                              <span className="rounded bg-rose-500/15 px-1 py-0.2 text-rose-200">
                                Bollywood
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </th>

                    {guess.attributes.map((attr) => {
                      const pres = getStatusPresentation(attr);
                      return (
                        <td key={attr.key} className="p-1.5 align-top">
                          <div
                            className={`flex min-h-[64px] flex-col justify-between rounded-lg px-2.5 py-2 ${pres.containerClass}`}
                          >
                            <span className="sr-only">{pres.srDescription}</span>
                            <span
                              className="line-clamp-2 text-xs font-semibold leading-snug"
                              title={attr.displayValue}
                              aria-hidden="true"
                            >
                              {attr.displayValue}
                            </span>
                            <span
                              className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wide opacity-90"
                              aria-hidden="true"
                            >
                              <span>{pres.symbol}</span>
                              <span>{pres.badgeText}</span>
                            </span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile responsive card list (zero horizontal overflow) */}
          <ul className="space-y-3 md:hidden" aria-label="Movie guesses">
            {orderedGuesses.map((guess, rowIdx) => (
              <li
                key={guess.movie.id}
                className="rounded-2xl border border-zinc-800 bg-[#121215] p-3.5 shadow-lg"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MoviePoster
                      movieId={guess.movie.id}
                      title={guess.movie.title}
                      posterUrl={guess.movie.posterUrl}
                      industry={guess.movie.industry}
                      size="xs"
                      decorative
                    />
                    <span className="truncate font-semibold text-zinc-50">
                      {guess.movie.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-zinc-400">
                    Guess #{evaluations.length - rowIdx}
                  </span>
                </div>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {guess.attributes.map((attr) => {
                    const pres = getStatusPresentation(attr);
                    return (
                      <li
                        key={attr.key}
                        className={`rounded-lg p-2 ${pres.containerClass}`}
                      >
                        <span className="sr-only">{pres.srDescription}</span>
                        <div
                          aria-hidden="true"
                          className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide opacity-80"
                        >
                          <span>{attr.label}</span>
                          <span>{pres.symbol}</span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="mt-1 line-clamp-2 text-xs font-semibold"
                        >
                          {attr.displayValue}
                        </div>
                        <div
                          aria-hidden="true"
                          className="mt-1 font-mono text-[10px] opacity-90"
                        >
                          {pres.badgeText}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
