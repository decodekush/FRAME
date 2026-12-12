"use client";

import type { AuthUserDto } from "@repo/shared";
import {
  Activity,
  BarChart3,
  Calendar,
  Clapperboard,
  Coins,
  Film,
  Flame,
  HelpCircle,
  LogIn,
  Trophy,
} from "lucide-react";

export type FramesNavTab = "play" | "dashboard" | "leaderboard";

interface FramesHeaderProps {
  puzzleNumber: number;
  puzzleDate: string;
  catalogCount: number;
  activeTab: FramesNavTab;
  onSelectTab: (tab: FramesNavTab) => void;
  user: AuthUserDto | null;
  streakCount: number;
  onOpenAuth: () => void;
  onOpenRules: () => void;
  onOpenStats: () => void;
  onOpenTelemetry: () => void;
}

export function FramesHeader({
  puzzleNumber,
  puzzleDate,
  catalogCount,
  activeTab,
  onSelectTab,
  user,
  streakCount,
  onOpenAuth,
  onOpenRules,
  onOpenStats,
  onOpenTelemetry,
}: FramesHeaderProps) {
  const navItems: Array<{
    id: FramesNavTab;
    label: string;
    icon: typeof Film;
  }> = [
    { id: "play", label: "Play", icon: Film },
    { id: "dashboard", label: "Dashboard", icon: Calendar },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#0a0a0c]/90 backdrop-blur-xl">
      <div className="mx-auto max-w-5xl px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900">
              <Clapperboard className="h-4 w-4 text-zinc-100" aria-hidden="true" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-extrabold tracking-tight text-zinc-50">
                FRAMES
              </span>
              <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-300">
                #{puzzleNumber}
              </span>
              <span
                className="hidden font-mono text-[11px] text-zinc-400 lg:inline"
                title={`Daily puzzle ${puzzleDate}`}
              >
                · {catalogCount.toLocaleString()} films
              </span>
            </div>
          </div>

          {/* Segmented Primary Tabs */}
          <nav
            aria-label="Primary navigation"
            className="order-3 flex w-full items-center justify-center gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900/70 p-0.5 sm:order-2 sm:w-auto"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-initial ${
                    isActive
                      ? "bg-white text-zinc-950 shadow-sm"
                      : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Status & Actions */}
          <div className="order-2 flex items-center gap-1 sm:order-3">
            <div
              title="Current daily streak"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-semibold text-zinc-200"
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  streakCount > 0 ? "text-orange-400" : "text-zinc-500"
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">{streakCount}d</span>
            </div>

            {user && (
              <button
                type="button"
                onClick={() => onSelectTab("dashboard")}
                title="Cinema coins"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800/60"
              >
                <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span className="tabular-nums">{user.coins}</span>
              </button>
            )}

            <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-zinc-800" />

            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
            >
              <HelpCircle className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Rules</span>
            </button>

            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
            >
              <BarChart3 className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Stats</span>
            </button>

            <button
              type="button"
              onClick={onOpenTelemetry}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
            >
              <Activity className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Cache</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => onSelectTab("dashboard")}
                className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 transition hover:bg-zinc-800"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-zinc-950">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[84px] truncate">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
