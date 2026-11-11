"use client";

import type { AttributeComparison, GuessEvaluation } from "@repo/shared";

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
        "border-emerald-400/60 bg-emerald-500/20 text-emerald-50",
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
      containerClass: "border-amber-400/60 bg-amber-500/20 text-amber-50",
      badgeText,
      symbol,
      srDescription: `${attr.label}: ${attr.displayValue}, close match. ${directionWord || attr.detail || ""}`.trim(),
    };
  }

  const symbol = directionArrow || "✕";
  const badgeText = directionArrow ? `Miss ${directionArrow}` : "Miss";
  return {
    containerClass: "border-slate-700/80 bg-slate-800/80 text-slate-200",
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
    <section aria-labelledby="guess-board-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="guess-board-heading"
          className="text-sm font-semibold uppercase tracking-wider text-slate-300"
        >
          Attribute Comparison Grid
        </h2>
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-sm border border-emerald-400/70 bg-emerald-500/40"
              aria-hidden="true"
            />
            Exact
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-sm border border-amber-400/70 bg-amber-500/40"
              aria-hidden="true"
            />
            Close / Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded-sm border border-slate-600 bg-slate-800"
              aria-hidden="true"
            />
            Miss
          </span>
          <span
            className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-amber-300"
            data-testid="guess-counter"
          >
            {evaluations.length}/{maxGuesses}
          </span>
        </div>
      </div>

      {/* Guess progress dots */}
      <div
        role="progressbar"
        aria-label="Guess progress"
        aria-valuemin={0}
        aria-valuemax={maxGuesses}
        aria-valuenow={evaluations.length}
        aria-valuetext={`${evaluations.length} of ${maxGuesses} guesses used, ${remaining} remaining`}
        className="grid grid-cols-10 gap-1.5"
      >
        {Array.from({ length: maxGuesses }).map((_, idx) => {
          const item = evaluations[idx];
          let barClass = "bg-slate-800 border-slate-700/80";
          if (item?.isCorrect) {
            barClass = "bg-emerald-500 border-emerald-400";
          } else if (item) {
            barClass = "bg-amber-500/80 border-amber-400";
          }
          return (
            <div
              key={idx}
              className={`h-2 rounded-full border transition-colors ${barClass}`}
            />
          );
        })}
      </div>

      {evaluations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#111827]/60 px-6 py-10 text-center">
          <p className="text-base font-medium text-slate-200">
            Make your first guess to uncover clues
          </p>
          <p className="mt-1.5 text-sm text-slate-400">
            Each movie reveals 8 attributes: release year, genres, box office,
            rating, critics score, studio, director, and top cast.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet semantic table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 bg-[#0e1422] shadow-xl md:block">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Guessed movies compared against today&apos;s secret film
              </caption>
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {COLUMN_HEADERS.map((col) => (
                    <th key={col} scope="col" className="px-3 py-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {orderedGuesses.map((guess, rowIdx) => (
                  <tr
                    key={guess.movie.id}
                    className="transition hover:bg-slate-900/50"
                  >
                    <th
                      scope="row"
                      className="max-w-[180px] px-3 py-3 font-semibold text-slate-50"
                    >
                      <div className="truncate" title={guess.movie.title}>
                        {guess.movie.title}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] font-normal text-slate-400">
                        Guess #{evaluations.length - rowIdx}
                      </div>
                    </th>

                    {guess.attributes.map((attr) => {
                      const pres = getStatusPresentation(attr);
                      return (
                        <td key={attr.key} className="p-1.5 align-top">
                          <div
                            className={`flex min-h-[68px] flex-col justify-between rounded-lg border px-2.5 py-2 ${pres.containerClass}`}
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
                className="rounded-2xl border border-slate-800 bg-[#111827] p-3.5 shadow-lg"
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <span className="font-semibold text-slate-50">
                    {guess.movie.title}
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    Guess #{evaluations.length - rowIdx}
                  </span>
                </div>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {guess.attributes.map((attr) => {
                    const pres = getStatusPresentation(attr);
                    return (
                      <li
                        key={attr.key}
                        className={`rounded-lg border p-2 ${pres.containerClass}`}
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
