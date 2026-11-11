"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  DailyPuzzleSummary,
  GuessEvaluation,
  MovieDto,
  MovieSearchItem,
} from "@repo/shared";
import { useDebouncedMovieSearch } from "../hooks/useDebouncedMovieSearch";
import { fetchDailyPuzzle, submitMovieGuess } from "../lib/api-client";
import {
  loadPlayerStats,
  loadStoredGame,
  recordCompletedGame,
  saveStoredGame,
  type PlayerStatistics,
} from "../lib/storage";
import { ClueSummaryBar } from "./ClueSummaryBar";
import { FramesHeader } from "./FramesHeader";
import { GameOutcomeBanner } from "./GameOutcomeBanner";
import { GuessBoard } from "./GuessBoard";
import { MovieSearchCombobox } from "./MovieSearchCombobox";

const HowToPlayModal = dynamic(
  () => import("./HowToPlayModal").then((mod) => mod.HowToPlayModal),
  { ssr: false },
);
const StatsModal = dynamic(
  () => import("./StatsModal").then((mod) => mod.StatsModal),
  { ssr: false },
);
const ArchiveModal = dynamic(
  () => import("./ArchiveModal").then((mod) => mod.ArchiveModal),
  { ssr: false },
);
const TelemetryModal = dynamic(
  () => import("./TelemetryModal").then((mod) => mod.TelemetryModal),
  { ssr: false },
);

type ActiveModal = "rules" | "stats" | "archive" | "telemetry" | null;

interface FramesGameProps {
  initialPuzzle: DailyPuzzleSummary;
  todayDate: string;
}

function summarizeEvaluationAnnouncement(
  guessNumber: number,
  maxGuesses: number,
  evaluation: GuessEvaluation,
  won: boolean,
  isGameOver: boolean,
  answerTitle?: string,
): string {
  if (won) {
    return `Congratulations! ${evaluation.movie.title} is correct. Solved in ${guessNumber} of ${maxGuesses} guesses.`;
  }
  const exactCount = evaluation.attributes.filter(
    (a) => a.status === "exact",
  ).length;
  const closeCount = evaluation.attributes.filter(
    (a) => a.status === "close",
  ).length;

  const base = `Guess ${guessNumber} of ${maxGuesses}: ${evaluation.movie.title}. ${exactCount} exact and ${closeCount} close attribute matches.`;
  if (isGameOver && answerTitle) {
    return `${base} Out of guesses. The answer was ${answerTitle}.`;
  }
  return base;
}

export function FramesGame({ initialPuzzle, todayDate }: FramesGameProps) {
  const [puzzle, setPuzzle] = useState<DailyPuzzleSummary>(initialPuzzle);
  const [evaluations, setEvaluations] = useState<GuessEvaluation[]>([]);
  const [won, setWon] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [answer, setAnswer] = useState<MovieDto | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [stats, setStats] = useState<PlayerStatistics>(() => loadPlayerStats());

  const search = useDebouncedMovieSearch({
    debounceMs: 180,
    limit: 10,
    cacheCapacity: 250,
  });

  const applySavedProgressForDate = useCallback((date: string) => {
    const saved = loadStoredGame(date);
    if (saved) {
      setEvaluations(saved.evaluations);
      setWon(saved.won);
      setIsGameOver(saved.isGameOver);
      setAnswer(saved.answer);
    } else {
      setEvaluations([]);
      setWon(false);
      setIsGameOver(false);
      setAnswer(undefined);
    }
    setSubmitError(null);
  }, []);

  // Hydrate saved progress & refresh daily puzzle summary after mount
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        applySavedProgressForDate(initialPuzzle.date);
      }
    });

    fetchDailyPuzzle(initialPuzzle.date)
      .then((fresh) => {
        if (active) setPuzzle(fresh);
      })
      .catch(() => {
        // Keep SSR initial puzzle if API is transiently unreachable
      });

    return () => {
      active = false;
    };
  }, [applySavedProgressForDate, initialPuzzle.date]);

  const guessedMovieIds = useMemo(
    () => new Set(evaluations.map((e) => e.movie.id)),
    [evaluations],
  );

  const handleSelectMovie = useCallback(
    async (movie: MovieSearchItem) => {
      if (isGameOver || isSubmitting || guessedMovieIds.has(movie.id)) {
        return;
      }

      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const nextGuessNumber = evaluations.length + 1;
        const response = await submitMovieGuess({
          movieId: movie.id,
          puzzleDate: puzzle.date,
          guessNumber: nextGuessNumber,
        });

        const nextEvaluations = [...evaluations, response.evaluation];
        setEvaluations(nextEvaluations);
        setWon(response.won);
        setIsGameOver(response.isGameOver);
        if (response.answer) {
          setAnswer(response.answer);
        }

        saveStoredGame({
          version: 1,
          date: puzzle.date,
          puzzleNumber: puzzle.puzzleNumber,
          evaluations: nextEvaluations,
          won: response.won,
          isGameOver: response.isGameOver,
          answer: response.answer,
        });

        if (response.isGameOver) {
          const updatedStats = recordCompletedGame(
            puzzle.date,
            response.won,
            nextEvaluations.length,
            puzzle.date === todayDate,
          );
          setStats(updatedStats);
        }

        setAnnouncement(
          summarizeEvaluationAnnouncement(
            nextGuessNumber,
            puzzle.maxGuesses,
            response.evaluation,
            response.won,
            response.isGameOver,
            response.answer?.title,
          ),
        );

        search.clearSearch();
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : "Could not submit your guess. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      evaluations,
      guessedMovieIds,
      isGameOver,
      isSubmitting,
      puzzle.date,
      puzzle.maxGuesses,
      puzzle.puzzleNumber,
      search,
      todayDate,
    ],
  );

  const handleSelectArchiveDate = useCallback(
    (date: string) => {
      search.clearSearch();
      applySavedProgressForDate(date);
      void fetchDailyPuzzle(date)
        .then((fresh) => setPuzzle(fresh))
        .catch(() => {
          // Ignore transient network error
        });
    },
    [applySavedProgressForDate, search],
  );

  const isArchive = puzzle.date !== todayDate;

  return (
    <div className="flex min-h-screen flex-col">
      <FramesHeader
        puzzleNumber={puzzle.puzzleNumber}
        puzzleDate={puzzle.date}
        isArchive={isArchive}
        totalCatalogCount={puzzle.totalCatalogCount}
        onOpenHowToPlay={() => setActiveModal("rules")}
        onOpenArchive={() => setActiveModal("archive")}
        onOpenStats={() => setActiveModal("stats")}
        onOpenTelemetry={() => setActiveModal("telemetry")}
        onSelectToday={() => handleSelectArchiveDate(todayDate)}
      />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        <section aria-labelledby="hero-title" className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1
              id="hero-title"
              className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl"
            >
              Daily Movie Mystery
            </h1>
            <p className="text-xs text-slate-400">
              {puzzle.stats.plays > 0
                ? `${puzzle.stats.plays} plays · ${puzzle.stats.winRate}% win rate`
                : `8 attributes · ${puzzle.maxGuesses} guesses`}
            </p>
          </div>
          <p className="max-w-2xl text-sm text-slate-300">
            Identify today&apos;s film using Spotle-style attribute clues across
            year, genres, box office, rating, critics score, studio, director,
            and cast.
          </p>
        </section>

        <section aria-label="Movie search">
          <MovieSearchCombobox
            query={search.query}
            onQueryChange={search.setQuery}
            onClear={search.clearSearch}
            results={search.results}
            totalMatches={search.totalMatches}
            isLoading={search.isLoading}
            isSubmitting={isSubmitting}
            disabled={isGameOver}
            error={search.error}
            lastSource={search.lastSource}
            lastLatencyMs={search.lastLatencyMs}
            guessedMovieIds={guessedMovieIds}
            onSelectMovie={(m) => void handleSelectMovie(m)}
          />

          {submitError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-sm text-rose-200"
            >
              {submitError}
            </div>
          )}
        </section>

        {/* Screen-reader live region announcing guess outcomes */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {isGameOver && answer && (
          <GameOutcomeBanner
            puzzleNumber={puzzle.puzzleNumber}
            won={won}
            evaluations={evaluations}
            maxGuesses={puzzle.maxGuesses}
            answer={answer}
            onOpenStats={() => setActiveModal("stats")}
            onOpenArchive={() => setActiveModal("archive")}
          />
        )}

        <ClueSummaryBar evaluations={evaluations} />

        <GuessBoard evaluations={evaluations} maxGuesses={puzzle.maxGuesses} />
      </main>

      <footer className="border-t border-slate-800/80 bg-[#0b111d] py-4 text-center text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>Frames · Daily Cinema Deduction</span>
          <span>
            Cached searches:{" "}
            <strong className="font-mono text-slate-200">
              {search.telemetry.apiCallReductionPct}%
            </strong>{" "}
            redundant REST calls avoided
          </span>
        </div>
      </footer>

      {activeModal === "rules" && (
        <HowToPlayModal isOpen onClose={() => setActiveModal(null)} />
      )}
      {activeModal === "stats" && (
        <StatsModal isOpen onClose={() => setActiveModal(null)} stats={stats} />
      )}
      {activeModal === "archive" && (
        <ArchiveModal
          isOpen
          onClose={() => setActiveModal(null)}
          activeDate={puzzle.date}
          onSelectDate={handleSelectArchiveDate}
        />
      )}
      {activeModal === "telemetry" && (
        <TelemetryModal
          isOpen
          onClose={() => setActiveModal(null)}
          telemetry={search.telemetry}
          totalCatalogCount={puzzle.totalCatalogCount}
          onResetTelemetry={search.resetTelemetry}
        />
      )}
    </div>
  );
}
