"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MAX_GUESSES,
  MAX_HINTS,
  type AuthUserDto,
  type BadgeDto,
  type CalendarMonthResponse,
  type DailyPuzzleSummary,
  type GuessEvaluation,
  type LeaderboardResponse,
  type MovieDto,
  type MovieSearchItem,
  type PuzzleHint,
  type UserDashboardResponse,
} from "@repo/shared";
import { ArrowLeft, Flame, KeyRound, Trophy } from "lucide-react";
import { useDebouncedMovieSearch } from "../hooks/useDebouncedMovieSearch";
import {
  ApiClientError,
  fetchAuthMe,
  fetchCalendarMonth,
  fetchDailyPuzzle,
  fetchLeaderboard,
  fetchUserDashboard,
  logoutUser,
  requestPuzzleHint,
  submitMovieGuess,
  unlockMissedDayWithCoins,
} from "../lib/api-client";
import {
  loadPlayerStats,
  loadStoredGame,
  recordCompletedGame,
  saveStoredGame,
  type PlayerStatistics,
} from "../lib/storage";
import { ClueSummaryBar } from "./ClueSummaryBar";
import { FramesHeader, type FramesNavTab } from "./FramesHeader";
import { GameOutcomeBanner } from "./GameOutcomeBanner";
import { GuessBoard } from "./GuessBoard";
import { HintPanel } from "./HintPanel";
import { MovieSearchCombobox } from "./MovieSearchCombobox";

const AuthModal = dynamic(() =>
  import("./AuthModal").then((mod) => mod.AuthModal),
);
const DashboardView = dynamic(() =>
  import("./DashboardView").then((mod) => mod.DashboardView),
);
const HowToPlayModal = dynamic(() =>
  import("./HowToPlayModal").then((mod) => mod.HowToPlayModal),
);
const LeaderboardView = dynamic(() =>
  import("./LeaderboardView").then((mod) => mod.LeaderboardView),
);
const StatsModal = dynamic(() =>
  import("./StatsModal").then((mod) => mod.StatsModal),
);
const TelemetryModal = dynamic(() =>
  import("./TelemetryModal").then((mod) => mod.TelemetryModal),
);

interface FramesGameProps {
  initialPuzzle: DailyPuzzleSummary;
  todayDate: string;
}

export function FramesGame({ initialPuzzle, todayDate }: FramesGameProps) {
  const [activeTab, setActiveTab] = useState<FramesNavTab>("play");
  const [activePuzzle, setActivePuzzle] =
    useState<DailyPuzzleSummary>(initialPuzzle);
  const [evaluations, setEvaluations] = useState<GuessEvaluation[]>([]);
  const [won, setWon] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [answer, setAnswer] = useState<MovieDto | undefined>(undefined);
  const [scoreEarned, setScoreEarned] = useState(0);
  const [coinsEarned, setCoinsEarned] = useState(0);
  const [newlyEarnedBadges, setNewlyEarnedBadges] = useState<BadgeDto[]>([]);

  const [hintsUsed, setHintsUsed] = useState(0);
  const [revealedHints, setRevealedHints] = useState<PuzzleHint[]>([]);
  const [isLoadingHint, setIsLoadingHint] = useState(false);
  const [hintError, setHintError] = useState<string | null>(null);

  const [stats, setStats] = useState<PlayerStatistics>(() => loadPlayerStats());

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // Auth, Dashboard & Leaderboard state
  const [authUser, setAuthUser] = useState<AuthUserDto | null>(null);
  const [oauthProviders, setOauthProviders] = useState({
    googleConfigured: false,
    githubConfigured: false,
    devFallbackEnabled: true,
  });
  const [dashboard, setDashboard] = useState<UserDashboardResponse | null>(null);
  const [calendar, setCalendar] = useState<CalendarMonthResponse | null>(null);
  const [isDashboardLoading, setIsDashboardLoading] = useState(false);
  const [isCalendarLoading, setIsCalendarLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(
    null,
  );
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  // Dialogs
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isTelemetryOpen, setIsTelemetryOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  const applyAttemptState = useCallback(
    (dash: UserDashboardResponse, targetDate: string) => {
      if (dash.activeAttempt.date !== targetDate) return;
      const attempt = dash.activeAttempt;
      setEvaluations(attempt.evaluations);
      setWon(attempt.status === "won");
      setIsGameOver(attempt.status === "won" || attempt.status === "lost");
      setAnswer(attempt.answer);
      setHintsUsed(attempt.hintsUsed);
      setRevealedHints(attempt.revealedHints);
      setScoreEarned(attempt.scoreEarned);
      setCoinsEarned(attempt.coinsEarned);
      saveStoredGame({
        version: 1,
        date: targetDate,
        puzzleNumber: activePuzzle.puzzleNumber,
        evaluations: attempt.evaluations,
        won: attempt.status === "won",
        isGameOver: attempt.status === "won" || attempt.status === "lost",
        answer: attempt.answer,
        hintsUsed: attempt.hintsUsed,
        revealedHints: attempt.revealedHints,
      });
    },
    [activePuzzle.puzzleNumber],
  );

  const refreshDashboard = useCallback(
    async (targetDate: string) => {
      setIsDashboardLoading(true);
      setDashboardError(null);
      try {
        const dash = await fetchUserDashboard(targetDate);
        setDashboard(dash);
        setCalendar((prev) =>
          prev &&
          (prev.year !== dash.calendar.year || prev.month !== dash.calendar.month)
            ? prev
            : dash.calendar,
        );
        setAuthUser(dash.user);
        applyAttemptState(dash, targetDate);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setAuthUser(null);
          setDashboard(null);
          return;
        }
        setDashboardError(
          err instanceof Error ? err.message : "Unable to load dashboard.",
        );
      } finally {
        setIsDashboardLoading(false);
      }
    },
    [applyAttemptState],
  );

  // Hydrate persisted guest puzzle + optional signed-in session on mount
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      await Promise.resolve();
      if (cancelled) return;

      const saved = loadStoredGame(initialPuzzle.date);
      if (saved) {
        setEvaluations(saved.evaluations);
        setWon(saved.won);
        setIsGameOver(saved.isGameOver);
        setAnswer(saved.answer);
        setHintsUsed(saved.hintsUsed ?? 0);
        setRevealedHints(saved.revealedHints ?? []);
      }
      setStats(loadPlayerStats());

      try {
        const me = await fetchAuthMe();
        if (cancelled) return;
        setOauthProviders(me.oauthProviders);
        setAuthUser(me.user);
        if (me.user) {
          const dash = await fetchUserDashboard(initialPuzzle.date);
          if (cancelled) return;
          setDashboard(dash);
          setCalendar(dash.calendar);
          setAuthUser(dash.user);
          applyAttemptState(dash, initialPuzzle.date);
        }
      } catch {
        // Offline / mocked environment falls back cleanly to guest mode
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialPuzzle.date, applyAttemptState]);

  const {
    query,
    setQuery,
    clearSearch,
    resetTelemetry,
    results,
    totalMatches,
    isLoading: isSearching,
    error: searchError,
    lastSource,
    lastLatencyMs,
    telemetry,
  } = useDebouncedMovieSearch({
    debounceMs: 180,
    limit: 10,
    cacheCapacity: 250,
  });

  const guessedMovieIds = useMemo(
    () => new Set(evaluations.map((entry) => entry.movie.id)),
    [evaluations],
  );

  const loadLeaderboardData = useCallback(async () => {
    setIsLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const data = await fetchLeaderboard();
      setLeaderboard(data);
    } catch (err) {
      setLeaderboardError(
        err instanceof Error ? err.message : "Failed to load leaderboard.",
      );
    } finally {
      setIsLeaderboardLoading(false);
    }
  }, []);

  const handleSelectTab = useCallback(
    (tab: FramesNavTab) => {
      setActiveTab(tab);
      if (tab === "dashboard" && authUser && !dashboard) {
        void refreshDashboard(activePuzzle.date);
      } else if (tab === "leaderboard") {
        void loadLeaderboardData();
      }
    },
    [authUser, dashboard, activePuzzle.date, refreshDashboard, loadLeaderboardData],
  );

  const handleRequestHint = useCallback(async () => {
    if (isGameOver || isLoadingHint || hintsUsed >= MAX_HINTS) return;
    setIsLoadingHint(true);
    setHintError(null);
    try {
      const res = await requestPuzzleHint({
        puzzleDate: activePuzzle.date,
        currentHintsUsed: hintsUsed,
      });
      setHintsUsed(res.hintsUsed);
      setRevealedHints(res.hints);
      saveStoredGame({
        version: 1,
        date: activePuzzle.date,
        puzzleNumber: activePuzzle.puzzleNumber,
        evaluations,
        won,
        isGameOver,
        answer,
        hintsUsed: res.hintsUsed,
        revealedHints: res.hints,
      });
      setAnnouncement(
        `Hint ${res.hintsUsed} of ${res.maxHints} revealed for Frames #${activePuzzle.puzzleNumber}.`,
      );
    } catch (err) {
      setHintError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to unlock hint right now.",
      );
    } finally {
      setIsLoadingHint(false);
    }
  }, [
    isGameOver,
    isLoadingHint,
    hintsUsed,
    activePuzzle.date,
    activePuzzle.puzzleNumber,
    evaluations,
    won,
    answer,
  ]);

  const handleSelectMovie = useCallback(
    async (movie: MovieSearchItem) => {
      if (isGameOver || isSubmitting) return;
      if (guessedMovieIds.has(movie.id)) {
        setSubmitError(`You have already guessed "${movie.title}".`);
        return;
      }

      const nextGuessNumber = evaluations.length + 1;
      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const response = await submitMovieGuess({
          puzzleDate: activePuzzle.date,
          movieId: movie.id,
          guessNumber: nextGuessNumber,
        });

        const updatedEvaluations = [...evaluations, response.evaluation];
        setEvaluations(updatedEvaluations);
        setWon(response.won);
        setIsGameOver(response.isGameOver);
        if (response.answer) {
          setAnswer(response.answer);
        }
        if (typeof response.scoreEarned === "number") {
          setScoreEarned(response.scoreEarned);
        }
        if (typeof response.coinsEarned === "number") {
          setCoinsEarned(response.coinsEarned);
        }
        if (response.newlyEarnedBadges) {
          setNewlyEarnedBadges(response.newlyEarnedBadges);
        }

        if (response.userStats) {
          const updatedUserStats = response.userStats;
          setAuthUser((prev) =>
            prev
              ? {
                  ...prev,
                  ...updatedUserStats,
                }
              : prev,
          );
        }

        clearSearch();

        saveStoredGame({
          version: 1,
          date: activePuzzle.date,
          puzzleNumber: activePuzzle.puzzleNumber,
          evaluations: updatedEvaluations,
          won: response.won,
          isGameOver: response.isGameOver,
          answer: response.answer,
          hintsUsed,
          revealedHints,
        });

        if (response.isGameOver) {
          const updatedStats = recordCompletedGame(
            activePuzzle.date,
            response.won,
            response.guessNumber,
            activePuzzle.date === todayDate,
          );
          setStats(updatedStats);
          if (authUser) {
            void refreshDashboard(activePuzzle.date);
          }
          setAnnouncement(
            response.won
              ? `Solved Frames #${activePuzzle.puzzleNumber} in ${response.guessNumber} guesses!`
              : `Game over. The movie was ${response.answer?.title ?? "revealed"}.`,
          );
        } else {
          setAnnouncement(
            `Guess ${response.guessNumber} of ${MAX_GUESSES}: ${movie.title} submitted.`,
          );
        }
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Could not submit your guess. Please try again.";
        setSubmitError(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isGameOver,
      isSubmitting,
      guessedMovieIds,
      evaluations,
      activePuzzle.date,
      activePuzzle.puzzleNumber,
      hintsUsed,
      revealedHints,
      clearSearch,
      todayDate,
      authUser,
      refreshDashboard,
    ],
  );

  const handlePlayPuzzleDate = useCallback(
    async (targetDate: string) => {
      setSubmitError(null);
      setHintError(null);
      setNewlyEarnedBadges([]);
      clearSearch();
      setActiveTab("play");

      try {
        const summary = await fetchDailyPuzzle(targetDate);
        setActivePuzzle(summary);

        if (authUser) {
          await refreshDashboard(targetDate);
        } else {
          const saved = loadStoredGame(targetDate);
          setEvaluations(saved?.evaluations ?? []);
          setWon(saved?.won ?? false);
          setIsGameOver(saved?.isGameOver ?? false);
          setAnswer(saved?.answer);
          setHintsUsed(saved?.hintsUsed ?? 0);
          setRevealedHints(saved?.revealedHints ?? []);
          setScoreEarned(0);
          setCoinsEarned(0);
        }
        setAnnouncement(
          `Loaded Frames #${summary.puzzleNumber} (${summary.date}).`,
        );
      } catch (err) {
        setSubmitError(
          err instanceof ApiClientError
            ? err.message
            : "Unable to open selected daily puzzle.",
        );
      }
    },
    [clearSearch, authUser, refreshDashboard],
  );

  const handleNavigateMonth = useCallback(async (year: number, month: number) => {
    setIsCalendarLoading(true);
    try {
      const nextCal = await fetchCalendarMonth(year, month);
      setCalendar(nextCal);
    } catch (err) {
      setDashboardError(
        err instanceof Error ? err.message : "Failed to load calendar month.",
      );
    } finally {
      setIsCalendarLoading(false);
    }
  }, []);

  const handleUnlockMissedDay = useCallback(
    async (date: string) => {
      await unlockMissedDayWithCoins(date);
      await handlePlayPuzzleDate(date);
    },
    [handlePlayPuzzleDate],
  );

  const handleSignedIn = useCallback(
    (signedInUser: AuthUserDto) => {
      setAuthUser(signedInUser);
      setNewlyEarnedBadges([]);
      void refreshDashboard(activePuzzle.date);
    },
    [activePuzzle.date, refreshDashboard],
  );

  const handleLogout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      setAuthUser(null);
      setDashboard(null);
      setCalendar(null);
      if (activePuzzle.date !== todayDate) {
        void handlePlayPuzzleDate(todayDate);
      }
    }
  }, [activePuzzle.date, todayDate, handlePlayPuzzleDate]);

  const effectiveStreak = authUser ? authUser.currentStreak : stats.currentStreak;
  const isPlayingUnlockedMissedDay = activePuzzle.date !== todayDate;

  return (
    <div className="flex min-h-screen flex-col">
      <FramesHeader
        puzzleNumber={activePuzzle.puzzleNumber}
        puzzleDate={activePuzzle.date}
        catalogCount={activePuzzle.totalCatalogCount}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={authUser}
        streakCount={effectiveStreak}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenRules={() => setIsRulesOpen(true)}
        onOpenStats={() => setIsStatsOpen(true)}
        onOpenTelemetry={() => setIsTelemetryOpen(true)}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-7 focus:outline-none sm:px-6"
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        {activeTab === "play" && (
          <>
            {/* Editorial Title Strip */}
            <section className="flex flex-col justify-between gap-4 border-b border-zinc-800/80 pb-5 sm:flex-row sm:items-end">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                  {isPlayingUnlockedMissedDay ? (
                    <span className="inline-flex items-center gap-1.5 text-indigo-300">
                      <KeyRound className="h-3 w-3" aria-hidden="true" />
                      Unlocked Missed Day · {activePuzzle.date}
                    </span>
                  ) : (
                    <span>Daily Challenge · {activePuzzle.date}</span>
                  )}

                  {isPlayingUnlockedMissedDay && (
                    <button
                      type="button"
                      onClick={() => void handlePlayPuzzleDate(todayDate)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-zinc-200 transition hover:bg-zinc-800"
                    >
                      <ArrowLeft className="h-2.5 w-2.5" aria-hidden="true" />
                      Back to Today
                    </button>
                  )}
                </div>

                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
                  Daily Movie Mystery
                </h1>
                <p className="mt-1 text-sm text-zinc-400">
                  Guess {isPlayingUnlockedMissedDay ? "the unlocked" : "today's"}{" "}
                  Hollywood or Bollywood film in {activePuzzle.maxGuesses} tries.
                </p>
              </div>

              <div className="flex items-center gap-5 self-start sm:self-end">
                <div className="text-left sm:text-right">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Guesses
                  </div>
                  <div
                    data-testid="hero-guess-counter"
                    className="font-mono text-xl font-bold tabular-nums text-zinc-50"
                  >
                    {evaluations.length}/{activePuzzle.maxGuesses}
                  </div>
                </div>
                <span aria-hidden="true" className="h-8 w-px bg-zinc-800" />
                <div className="text-left sm:text-right">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Streak
                  </div>
                  <div className="inline-flex items-center gap-1 font-mono text-xl font-bold tabular-nums text-zinc-50">
                    <Flame
                      className={`h-4 w-4 ${
                        effectiveStreak > 0 ? "text-orange-400" : "text-zinc-500"
                      }`}
                      aria-hidden="true"
                    />
                    {effectiveStreak}d
                  </div>
                </div>
              </div>
            </section>

            {/* Outcome Summary when game completes */}
            {isGameOver && answer && (
              <GameOutcomeBanner
                puzzleNumber={activePuzzle.puzzleNumber}
                won={won}
                evaluations={evaluations}
                maxGuesses={activePuzzle.maxGuesses}
                answer={answer}
                scoreEarned={scoreEarned}
                coinsEarned={coinsEarned}
                newlyEarnedBadges={newlyEarnedBadges}
                isAuthenticated={Boolean(authUser)}
                onOpenStats={() => setIsStatsOpen(true)}
                onOpenDashboard={() => handleSelectTab("dashboard")}
                onOpenLeaderboard={() => handleSelectTab("leaderboard")}
                onOpenAuth={() => setIsAuthOpen(true)}
              />
            )}

            {/* Centered Focal Stage: Slim Hint Bar + Search */}
            <div className="mx-auto w-full max-w-3xl space-y-3">
              <HintPanel
                hints={revealedHints}
                hintsUsed={hintsUsed}
                maxHints={MAX_HINTS}
                isLoading={isLoadingHint}
                disabled={isGameOver || isSubmitting}
                error={hintError}
                onRequestHint={() => void handleRequestHint()}
              />

              <MovieSearchCombobox
                query={query}
                onQueryChange={setQuery}
                onClear={clearSearch}
                results={results}
                totalMatches={totalMatches}
                isLoading={isSearching}
                isSubmitting={isSubmitting}
                disabled={isGameOver}
                error={submitError ?? searchError}
                lastSource={lastSource}
                lastLatencyMs={lastLatencyMs}
                guessedMovieIds={guessedMovieIds}
                onSelectMovie={(movie) => void handleSelectMovie(movie)}
              />
            </div>

            {/* Deduced Clues Tracker */}
            <ClueSummaryBar evaluations={evaluations} />

            {/* Guess Comparison Grid */}
            <GuessBoard
              evaluations={evaluations}
              maxGuesses={activePuzzle.maxGuesses}
            />
          </>
        )}

        {activeTab === "dashboard" && (
          <DashboardView
            dashboard={dashboard}
            calendar={calendar}
            isLoading={isDashboardLoading}
            isCalendarLoading={isCalendarLoading}
            error={dashboardError}
            onOpenAuth={() => setIsAuthOpen(true)}
            onLogout={() => void handleLogout()}
            onNavigateMonth={(year, month) =>
              void handleNavigateMonth(year, month)
            }
            onUnlockMissedDay={handleUnlockMissedDay}
            onPlayPuzzleDate={(date) => void handlePlayPuzzleDate(date)}
          />
        )}

        {activeTab === "leaderboard" && (
          <LeaderboardView
            data={leaderboard}
            currentUserId={authUser?.id ?? null}
            isLoading={isLeaderboardLoading}
            error={leaderboardError}
            onRefresh={() => void loadLeaderboardData()}
          />
        )}
      </main>

      <footer className="border-t border-zinc-800/80 py-5 text-center text-xs text-zinc-400">
        Frames · Daily Cinema Deduction · Press{" "}
        <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
          /
        </kbd>{" "}
        to search ·{" "}
        <button
          type="button"
          onClick={() => handleSelectTab("leaderboard")}
          className="inline-flex items-center gap-1 font-medium text-zinc-200 hover:text-white hover:underline"
        >
          <Trophy className="h-3 w-3 text-zinc-400" aria-hidden="true" />
          Global Standings
        </button>
      </footer>

      {isAuthOpen && (
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          oauthProviders={oauthProviders}
          onSignedIn={handleSignedIn}
        />
      )}

      {isRulesOpen && (
        <HowToPlayModal
          isOpen={isRulesOpen}
          onClose={() => setIsRulesOpen(false)}
        />
      )}

      {isStatsOpen && (
        <StatsModal
          isOpen={isStatsOpen}
          onClose={() => setIsStatsOpen(false)}
          stats={stats}
        />
      )}

      {isTelemetryOpen && (
        <TelemetryModal
          isOpen={isTelemetryOpen}
          onClose={() => setIsTelemetryOpen(false)}
          telemetry={telemetry}
          totalCatalogCount={activePuzzle.totalCatalogCount}
          onResetTelemetry={resetTelemetry}
        />
      )}
    </div>
  );
}
