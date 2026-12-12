"use client";

import type { LeaderboardResponse } from "@repo/shared";
import { Award, Flame, Lightbulb, RefreshCw, Trophy } from "lucide-react";

interface LeaderboardViewProps {
  data: LeaderboardResponse | null;
  currentUserId: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function LeaderboardView({
  data,
  currentUserId,
  isLoading,
  error,
  onRefresh,
}: LeaderboardViewProps) {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#121215] shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100">
              <Trophy className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-zinc-50">
                Global Cinephile Leaderboard
              </h1>
              <p className="text-xs text-zinc-400">
                {data
                  ? `${data.totalPlayers} ranked players · ${
                      data.currentUserRank
                        ? `Your Rank: #${data.currentUserRank}`
                        : "Sign in & solve daily to join"
                    }`
                  : "Fetching standings..."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {error && (
          <p role="alert" className="px-5 pt-3 text-xs text-rose-300">
            {error}
          </p>
        )}

        {isLoading && !data ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            Loading leaderboard standings...
          </div>
        ) : data && data.entries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/60 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th scope="col" className="px-4 py-3">
                    Rank
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Player
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Score
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Avg Hints
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Avg Guesses
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Streak
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Top Badge
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {data.entries.map((entry) => {
                  const isMe = currentUserId === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={
                        isMe
                          ? "bg-zinc-800/60 text-zinc-50"
                          : "text-zinc-200 transition hover:bg-zinc-900/70"
                      }
                    >
                      <td className="px-4 py-3 font-mono font-bold">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                            entry.rank === 1
                              ? "bg-white text-zinc-950"
                              : entry.rank === 2
                                ? "bg-zinc-300 text-zinc-950"
                                : entry.rank === 3
                                  ? "bg-zinc-600 text-zinc-50"
                                  : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {entry.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800 font-semibold text-zinc-100">
                            {entry.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <div className="font-semibold text-zinc-100">
                              {entry.name}
                              {isMe && (
                                <span className="ml-1.5 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                                  YOU
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-400">
                              @{entry.username} · {entry.totalWins} wins
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-emerald-300">
                        {entry.totalScore.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-200">
                        {entry.avgHintsUsed.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                        {entry.avgGuesses.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 text-zinc-200">
                          <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                          {entry.currentStreak}d
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {entry.topBadgeLabel ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-200">
                            <Award className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                            {entry.topBadgeLabel}
                          </span>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-sm text-zinc-400">
            No ranked players yet. Be the first to solve today&apos;s film!
          </div>
        )}

        <div className="border-t border-zinc-800 bg-zinc-900/40 px-5 py-3 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
            <Lightbulb className="h-3 w-3 text-zinc-300" aria-hidden="true" />
            Scoring &amp; Tie-Breaker:
          </span>{" "}
          {data?.scoringFormulaSummary ??
            "1000 base pts - 75/extra guess - 160/hint + 10*min(streak,30). Ties break by lowest Avg Hints, then Avg Guesses, then Max Streak."}
        </div>
      </section>
    </div>
  );
}
