"use client";

import { useState } from "react";
import {
  Award,
  BarChart3,
  Calendar,
  Check,
  Coins,
  Film,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  formatBoxOffice,
  generateShareGrid,
  type BadgeDto,
  type GuessEvaluation,
  type MovieDto,
} from "@repo/shared";
import { MoviePoster } from "./MoviePoster";

interface GameOutcomeBannerProps {
  puzzleNumber: number;
  won: boolean;
  evaluations: readonly GuessEvaluation[];
  maxGuesses: number;
  answer: MovieDto;
  scoreEarned?: number;
  coinsEarned?: number;
  newlyEarnedBadges?: BadgeDto[];
  isAuthenticated?: boolean;
  onOpenStats: () => void;
  onOpenDashboard: () => void;
  onOpenLeaderboard: () => void;
  onOpenAuth?: () => void;
}

export function GameOutcomeBanner({
  puzzleNumber,
  won,
  evaluations,
  maxGuesses,
  answer,
  scoreEarned = 0,
  coinsEarned = 0,
  newlyEarnedBadges = [],
  isAuthenticated = false,
  onOpenStats,
  onOpenDashboard,
  onOpenLeaderboard,
  onOpenAuth,
}: GameOutcomeBannerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyShare = async () => {
    const shareText = generateShareGrid(
      puzzleNumber,
      evaluations,
      maxGuesses,
      won,
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      aria-labelledby="outcome-heading"
      className={`rounded-2xl border bg-[#121215] p-5 shadow-xl ${
        won ? "border-emerald-500/40" : "border-rose-500/35"
      }`}
    >
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <MoviePoster
            movieId={answer.id}
            title={answer.title}
            posterUrl={answer.posterUrl}
            industry={answer.industry}
            size="lg"
            priority
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-100">
                {won ? (
                  <>
                    <Trophy className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    Solved in {evaluations.length}/{maxGuesses}
                  </>
                ) : (
                  <>
                    <Film className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                    Out of guesses ({maxGuesses}/{maxGuesses})
                  </>
                )}
              </div>

              {answer.industry && (
                <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                  {answer.industry}
                </span>
              )}

              {won && (coinsEarned > 0 || scoreEarned > 0) && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-200">
                  <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  +{coinsEarned} coins · +{scoreEarned} pts
                </span>
              )}
            </div>

            <h2
              id="outcome-heading"
              className="text-xl font-bold text-zinc-50 sm:text-2xl"
            >
              {won ? "Curtain Call — You Nailed It!" : "The Credits Roll..."}
            </h2>

            <p className="text-sm text-zinc-300">
              The film for Frames #{puzzleNumber} was{" "}
              <strong className="font-bold text-white">
                {answer.title} ({answer.releaseYear})
              </strong>
            </p>

            {won && !isAuthenticated && onOpenAuth && (
              <div className="rounded-xl border border-zinc-700 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-200">
                <Sparkles className="mr-1 inline h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
                Sign in with Google or GitHub to bank +10 coins, extend your daily
                streak, and rank on the leaderboard.{" "}
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="font-semibold text-white underline hover:text-zinc-200"
                >
                  Sign In
                </button>
              </div>
            )}

            {newlyEarnedBadges.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {newlyEarnedBadges.map((badge) => (
                  <span
                    key={badge.badgeCode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200"
                  >
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    Badge Unlocked: {badge.label}
                  </span>
                ))}
              </div>
            )}

            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-zinc-300 sm:grid-cols-3">
            <div>
              <dt className="text-zinc-400">Director</dt>
              <dd className="font-semibold text-zinc-100">{answer.director}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Studio</dt>
              <dd className="font-semibold text-zinc-100">{answer.studio}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Box Office</dt>
              <dd className="font-semibold text-zinc-100">
                {formatBoxOffice(answer.boxOffice)}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Genres</dt>
              <dd className="font-semibold text-zinc-100">
                {answer.genres.join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Score / Rating</dt>
              <dd className="font-semibold text-zinc-100">
                {answer.criticsScore.toFixed(1)} · {answer.contentRating}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Top Cast</dt>
              <dd className="font-semibold text-zinc-100">
                {answer.topCast.join(", ")}
              </dd>
            </div>
          </dl>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 shadow transition hover:bg-zinc-200"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Copied Grid!
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share Result
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800"
          >
            <Calendar className="h-4 w-4 text-zinc-300" aria-hidden="true" />
            Calendar &amp; Badges
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800"
          >
            <Trophy className="h-4 w-4 text-zinc-300" aria-hidden="true" />
            Leaderboard
          </button>

          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800"
          >
            <BarChart3 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Statistics
          </button>
        </div>
      </div>
    </section>
  );
}
