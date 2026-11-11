"use client";

import { MAX_GUESSES } from "@repo/shared";
import type { PlayerStatistics } from "../lib/storage";
import { ModalDialog } from "./ModalDialog";

interface StatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: PlayerStatistics;
}

export function StatsModal({ isOpen, onClose, stats }: StatsModalProps) {
  const winRate =
    stats.gamesPlayed === 0
      ? 0
      : Math.round((stats.gamesWon / stats.gamesPlayed) * 100);

  const maxBucket = Math.max(
    1,
    ...Object.values(stats.guessDistribution).map(Number),
  );

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title="Your Statistics">
      <div className="space-y-6">
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: "Played", value: stats.gamesPlayed },
            { label: "Win %", value: `${winRate}%` },
            { label: "Streak", value: stats.currentStreak },
            { label: "Best", value: stats.maxStreak },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800 bg-slate-900/90 px-2 py-3"
            >
              <div className="font-mono text-xl font-bold text-slate-50">
                {item.value}
              </div>
              <div className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400">
                {item.label}
              </div>
            </div>
          ))}
        </div>

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Guess Distribution
          </h3>
          <div className="space-y-1.5">
            {Array.from({ length: MAX_GUESSES }).map((_, idx) => {
              const guessNum = idx + 1;
              const count = stats.guessDistribution[guessNum] ?? 0;
              const pct = Math.max(8, Math.round((count / maxBucket) * 100));

              return (
                <div key={guessNum} className="flex items-center gap-2 text-xs">
                  <span className="w-5 text-right font-mono text-slate-400">
                    {guessNum}
                  </span>
                  <div className="flex-1">
                    <div
                      className={`flex h-5 items-center justify-end rounded px-2 font-mono text-[11px] font-semibold ${
                        count > 0
                          ? "bg-emerald-500/80 text-slate-950"
                          : "bg-slate-800 text-slate-400"
                      }`}
                      style={{ width: count > 0 ? `${pct}%` : "28px" }}
                    >
                      {count}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
