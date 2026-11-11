"use client";

import { BarChart3, Calendar, Gauge, HelpCircle } from "lucide-react";

interface FramesHeaderProps {
  puzzleNumber: number;
  puzzleDate: string;
  isArchive: boolean;
  totalCatalogCount: number;
  onOpenHowToPlay: () => void;
  onOpenArchive: () => void;
  onOpenStats: () => void;
  onOpenTelemetry: () => void;
  onSelectToday?: () => void;
}

export function FramesHeader({
  puzzleNumber,
  puzzleDate,
  isArchive,
  totalCatalogCount,
  onOpenHowToPlay,
  onOpenArchive,
  onOpenStats,
  onOpenTelemetry,
  onSelectToday,
}: FramesHeaderProps) {
  return (
    <header className="border-b border-slate-800/80 bg-[#0b111d]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-300 shadow-inner"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M7 4v16" />
              <path d="M17 4v16" />
              <path d="M3 9h4" />
              <path d="M3 15h4" />
              <path d="M17 9h4" />
              <path d="M17 15h4" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-slate-50 sm:text-xl">
                FRAMES
              </span>
              <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                #{puzzleNumber}
              </span>
              {isArchive && onSelectToday && (
                <button
                  type="button"
                  onClick={onSelectToday}
                  className="rounded-full border border-sky-400/40 bg-sky-400/10 px-2.5 py-0.5 text-xs font-medium text-sky-200 transition hover:bg-sky-400/20"
                >
                  Return to Today
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400">
              {puzzleDate} · {totalCatalogCount.toLocaleString()} indexed films
            </p>
          </div>
        </div>

        <nav aria-label="Game controls" className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenHowToPlay}
            title="How to play Frames"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:px-3 sm:text-sm"
          >
            <HelpCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Rules</span>
          </button>

          <button
            type="button"
            onClick={onOpenArchive}
            title="Browse puzzle archive"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:px-3 sm:text-sm"
          >
            <Calendar className="h-4 w-4 text-sky-300" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Archive</span>
          </button>

          <button
            type="button"
            onClick={onOpenStats}
            title="View player statistics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:px-3 sm:text-sm"
          >
            <BarChart3 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Stats</span>
          </button>

          <button
            type="button"
            onClick={onOpenTelemetry}
            title="View search cache and latency telemetry"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:px-3 sm:text-sm"
          >
            <Gauge className="h-4 w-4 text-violet-300" aria-hidden="true" />
            <span className="sr-only md:not-sr-only">Cache</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
