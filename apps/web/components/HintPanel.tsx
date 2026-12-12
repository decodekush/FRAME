"use client";

import { MAX_HINTS, type PuzzleHint } from "@repo/shared";
import { Lightbulb, Sparkles } from "lucide-react";

interface HintPanelProps {
  hints: PuzzleHint[];
  hintsUsed: number;
  maxHints?: number;
  isLoading: boolean;
  disabled: boolean;
  error: string | null;
  onRequestHint: () => void;
}

export function HintPanel({
  hints,
  hintsUsed,
  maxHints = MAX_HINTS,
  isLoading,
  disabled,
  error,
  onRequestHint,
}: HintPanelProps) {
  const remaining = Math.max(0, maxHints - hintsUsed);
  const canReveal = !disabled && !isLoading && remaining > 0;

  return (
    <section
      aria-label="Progressive hints"
      className="rounded-xl border border-zinc-800 bg-[#121215] px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Lightbulb className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
          <span className="font-semibold text-zinc-100">Hints</span>
          <span className="font-mono text-[11px] tabular-nums text-zinc-400">
            ({hintsUsed}/{maxHints})
          </span>
          <span className="hidden text-zinc-400 sm:inline">
            · Fewer hints earn higher score &amp; win tie-breakers
          </span>
        </div>

        <button
          type="button"
          onClick={onRequestHint}
          disabled={!canReveal}
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
            canReveal
              ? "border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700 hover:text-white"
              : "cursor-not-allowed text-zinc-500"
          }`}
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          {isLoading
            ? "Unlocking..."
            : remaining === 0
              ? "All Hints Revealed"
              : `Reveal Hint (${remaining} left)`}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-rose-300">
          {error}
        </p>
      )}

      {hints.length > 0 && (
        <ul className="mt-2.5 grid gap-2 border-t border-zinc-800 pt-2.5 sm:grid-cols-3">
          {hints.map((hint) => (
            <li
              key={hint.level}
              className="animate-frame-reveal rounded-lg border border-zinc-700/80 bg-zinc-900 px-3 py-2"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Hint {hint.level} · {hint.label}
              </div>
              <p className="mt-0.5 text-xs font-medium text-zinc-100">
                {hint.text}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
