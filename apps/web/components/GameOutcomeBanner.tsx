"use client";

import { useState } from "react";
import { BarChart3, Check, Copy, Film, Share2, Trophy } from "lucide-react";
import {
  formatBoxOffice,
  generateShareGrid,
  type GuessEvaluation,
  type MovieDto,
} from "@repo/shared";

interface GameOutcomeBannerProps {
  puzzleNumber: number;
  won: boolean;
  evaluations: readonly GuessEvaluation[];
  maxGuesses: number;
  answer: MovieDto;
  onOpenStats: () => void;
  onOpenArchive: () => void;
}

export function GameOutcomeBanner({
  puzzleNumber,
  won,
  evaluations,
  maxGuesses,
  answer,
  onOpenStats,
  onOpenArchive,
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
      className={`rounded-2xl border p-5 shadow-xl ${
        won
          ? "border-emerald-400/50 bg-emerald-950/30"
          : "border-rose-400/40 bg-rose-950/20"
      }`}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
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

          <h2
            id="outcome-heading"
            className="text-xl font-bold text-slate-50 sm:text-2xl"
          >
            {won ? "Curtain Call — You Nailed It!" : "The Credits Roll..."}
          </h2>

          <p className="text-sm text-slate-300">
            The film for Frames #{puzzleNumber} was{" "}
            <strong className="font-bold text-amber-300">
              {answer.title} ({answer.releaseYear})
            </strong>
          </p>

          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-300 sm:grid-cols-3">
            <div>
              <dt className="text-slate-400">Director</dt>
              <dd className="font-semibold text-slate-100">{answer.director}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Studio</dt>
              <dd className="font-semibold text-slate-100">{answer.studio}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Box Office</dt>
              <dd className="font-semibold text-slate-100">
                {formatBoxOffice(answer.boxOffice)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Genres</dt>
              <dd className="font-semibold text-slate-100">
                {answer.genres.join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Score / Rating</dt>
              <dd className="font-semibold text-slate-100">
                {answer.criticsScore.toFixed(1)} · {answer.contentRating}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Top Cast</dt>
              <dd className="font-semibold text-slate-100">
                {answer.topCast.join(", ")}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
          <button
            type="button"
            onClick={() => void handleCopyShare()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow transition hover:bg-amber-300"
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
            onClick={onOpenStats}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:bg-slate-800"
          >
            <BarChart3 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            Statistics
          </button>

          <button
            type="button"
            onClick={onOpenArchive}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:bg-slate-800"
          >
            <Copy className="h-4 w-4 text-sky-300" aria-hidden="true" />
            Play Archive
          </button>
        </div>
      </div>
    </section>
  );
}
