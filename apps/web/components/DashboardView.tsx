"use client";

import { useState, type ReactNode } from "react";
import {
  MISSED_DAY_UNLOCK_COST,
  type BadgeDto,
  type CalendarDayItem,
  type CalendarMonthResponse,
  type UserDashboardResponse,
} from "@repo/shared";
import {
  Award,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Sparkles,
  Trophy,
  UserCircle2,
} from "lucide-react";

interface DashboardViewProps {
  dashboard: UserDashboardResponse | null;
  calendar: CalendarMonthResponse | null;
  isLoading: boolean;
  isCalendarLoading: boolean;
  error: string | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onNavigateMonth: (year: number, month: number) => void;
  onUnlockMissedDay: (date: string) => Promise<void>;
  onPlayPuzzleDate: (date: string) => void;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function DashboardView({
  dashboard,
  calendar,
  isLoading,
  isCalendarLoading,
  error,
  onOpenAuth,
  onLogout,
  onNavigateMonth,
  onUnlockMissedDay,
  onPlayPuzzleDate,
}: DashboardViewProps) {
  const [selectedUnlockDate, setSelectedUnlockDate] = useState<string | null>(null);
  const [unlockingDate, setUnlockingDate] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  if (isLoading && !dashboard) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-300">
        Loading your Frames profile, streak calendar, and badges...
      </section>
    );
  }

  if (!dashboard) {
    return (
      <section className="mx-auto max-w-lg rounded-2xl border border-zinc-800 bg-[#121215] p-8 text-center shadow-xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100">
          <UserCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-zinc-50">
          Sign In for Streaks, Coins &amp; Badges
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Sign in with Google or GitHub to earn{" "}
          <strong className="text-zinc-200">+10 coins</strong> per daily solve,
          track solved vs. missed days on your monthly calendar, spend{" "}
          <strong className="text-zinc-200">70 coins</strong> to unlock missed
          days, and collect milestone badges.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow transition hover:bg-zinc-200"
        >
          Sign In with Google / GitHub
        </button>
      </section>
    );
  }

  const { user, badges, rank } = dashboard;
  const activeCalendar = calendar ?? dashboard.calendar;
  const firstWeekday = new Date(
    Date.UTC(activeCalendar.year, activeCalendar.month - 1, 1),
  ).getUTCDay();

  const handlePrevMonth = () => {
    const prevMonth = activeCalendar.month === 1 ? 12 : activeCalendar.month - 1;
    const prevYear =
      activeCalendar.month === 1 ? activeCalendar.year - 1 : activeCalendar.year;
    setSelectedUnlockDate(null);
    onNavigateMonth(prevYear, prevMonth);
  };

  const handleNextMonth = () => {
    const nextMonth = activeCalendar.month === 12 ? 1 : activeCalendar.month + 1;
    const nextYear =
      activeCalendar.month === 12 ? activeCalendar.year + 1 : activeCalendar.year;
    setSelectedUnlockDate(null);
    onNavigateMonth(nextYear, nextMonth);
  };

  const handleDayClick = (day: CalendarDayItem) => {
    setUnlockError(null);
    if (
      day.status === "today_unsolved" ||
      day.status === "today_solved" ||
      day.status === "unlocked" ||
      day.status === "solved"
    ) {
      if (day.status === "today_unsolved" || day.status === "unlocked") {
        onPlayPuzzleDate(day.date);
      }
      return;
    }

    if (day.status === "missed" && day.canUnlockWithCoins) {
      setSelectedUnlockDate((prev) => (prev === day.date ? null : day.date));
    }
  };

  const handleConfirmUnlock = async () => {
    if (!selectedUnlockDate) return;
    setUnlockingDate(selectedUnlockDate);
    setUnlockError(null);
    try {
      await onUnlockMissedDay(selectedUnlockDate);
      setSelectedUnlockDate(null);
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : "Could not unlock missed day.",
      );
    } finally {
      setUnlockingDate(null);
    }
  };

  const monthlyBadges = badges.filter((b) => b.category === "monthly");
  const milestoneBadges = badges.filter((b) => b.category === "milestone");

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Structured Profile & Economy Header */}
      <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#121215] shadow-xl">
        <div className="flex flex-col justify-between gap-4 border-b border-zinc-800 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-base font-bold text-zinc-100">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-zinc-50">{user.name}</h1>
                <span className="font-mono text-xs text-zinc-400">
                  @{user.username}
                </span>
                {rank && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-200">
                    <Trophy className="h-3 w-3 text-zinc-300" aria-hidden="true" />
                    #{rank}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-zinc-400">
                {user.email} · {user.totalWins} solves in {user.totalPlayed} games
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 sm:self-center"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>

        <div className="grid grid-cols-2 divide-y divide-zinc-800 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
              Streak
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-50">
              {user.currentStreak}d
            </div>
            <div className="text-[11px] text-zinc-400">Best {user.maxStreak}d</div>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Coins
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-50">
              {user.coins}
            </div>
            <div className="text-[11px] text-zinc-400">
              +10 win · {MISSED_DAY_UNLOCK_COST} unlock
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              Total Score
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-50">
              {user.totalScore.toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-400">Hint-precision rank</div>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <Award className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
              Badges
            </div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-50">
              {badges.filter((b) => b.unlocked).length}
            </div>
            <div className="text-[11px] text-zinc-400">
              of {badges.length} unlocked
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
      {/* LeetCode-style Monthly Streak & Unlock Calendar */}
      <section
        aria-labelledby="calendar-heading"
        className="rounded-2xl border border-zinc-800 bg-[#121215] p-5 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-zinc-300" aria-hidden="true" />
              <h2 id="calendar-heading" className="text-base font-bold text-zinc-50">
                Daily Puzzle Calendar ·{" "}
                {MONTH_NAMES[activeCalendar.month - 1]} {activeCalendar.year}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              Solved {activeCalendar.solvedCount} of {activeCalendar.eligibleCount}{" "}
              eligible days this month ·{" "}
              {activeCalendar.monthBadgeEarned ? (
                <span className="font-semibold text-emerald-300">
                  Monthly Perfection Badge Earned!
                </span>
              ) : (
                <span>
                  Complete all eligible days (or unlock missed ones for{" "}
                  {MISSED_DAY_UNLOCK_COST} coins) to claim this month&apos;s badge.
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={isCalendarLoading}
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
              aria-label="Previous calendar month"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={isCalendarLoading}
              className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
              aria-label="Next calendar month"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {WEEKDAYS.map((dayName) => (
            <div key={dayName} className="py-1">
              {dayName}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstWeekday }).map((_, idx) => (
            <div key={`pad-${idx}`} aria-hidden="true" className="h-14 rounded-xl" />
          ))}

          {activeCalendar.days.map((day) => {
            const dayNum = Number(day.date.slice(-2));
            const isSelected = selectedUnlockDate === day.date;

            let cardStyle =
              "border-zinc-800/80 bg-zinc-950/60 text-zinc-500 cursor-default";
            let statusIcon: ReactNode = (
              <Lock className="h-3 w-3 opacity-45" aria-hidden="true" />
            );
            let subLabel = "";
            let clickable = false;

            if (day.status === "solved" || day.status === "today_solved") {
              cardStyle =
                "border-emerald-500/40 bg-emerald-500/15 text-emerald-100 cursor-default";
              statusIcon = <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />;
              subLabel = day.guessesUsed ? `${day.guessesUsed}g` : "Won";
            } else if (day.status === "today_unsolved") {
              cardStyle =
                "border-zinc-300 bg-zinc-800 text-zinc-50 hover:bg-zinc-700 cursor-pointer";
              statusIcon = <Play className="h-3.5 w-3.5 text-zinc-100" aria-hidden="true" />;
              subLabel = "Play";
              clickable = true;
            } else if (day.status === "unlocked") {
              cardStyle =
                "border-indigo-400/50 bg-indigo-500/15 text-indigo-100 hover:bg-indigo-500/25 cursor-pointer";
              statusIcon = <KeyRound className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />;
              subLabel = "Open";
              clickable = true;
            } else if (day.status === "missed") {
              if (day.canUnlockWithCoins) {
                cardStyle = isSelected
                  ? "border-zinc-200 bg-zinc-800 text-white cursor-pointer"
                  : "border-rose-500/30 bg-rose-500/[0.08] text-rose-100 hover:border-zinc-400 hover:bg-zinc-800 cursor-pointer";
                statusIcon = <Coins className="h-3 w-3 text-zinc-300" aria-hidden="true" />;
                subLabel = `${day.unlockCost}c`;
                clickable = true;
              } else {
                cardStyle = "border-zinc-800 bg-zinc-900/50 text-zinc-400";
                statusIcon = null;
                subLabel = "Missed";
              }
            }

            return (
              <button
                key={day.date}
                type="button"
                disabled={!clickable}
                onClick={() => handleDayClick(day)}
                className={`flex h-14 flex-col items-center justify-between rounded-xl border p-1.5 text-xs transition ${cardStyle}`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono font-bold">
                    {dayNum}
                    <span className="sr-only">
                      {" "}
                      {MONTH_NAMES[activeCalendar.month - 1]} —{" "}
                      {day.status.replace("_", " ")}
                    </span>
                  </span>
                  {statusIcon}
                </div>
                <span className="font-mono text-[10px] leading-none opacity-85">
                  {subLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Inline 70-coin missed-day unlock confirmation */}
        {selectedUnlockDate && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-700 bg-zinc-900 p-3.5 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-zinc-100">
                Unlock missed daily movie for {selectedUnlockDate}
              </p>
              <p className="text-zinc-300">
                {user.coins >= MISSED_DAY_UNLOCK_COST
                  ? `Spend ${MISSED_DAY_UNLOCK_COST} coins (balance: ${user.coins}) to play and earn this day's completion.`
                  : `You have ${user.coins} coins and need ${MISSED_DAY_UNLOCK_COST} coins to unlock a missed day (+10 per daily win).`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedUnlockDate(null)}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  user.coins < MISSED_DAY_UNLOCK_COST || unlockingDate !== null
                }
                onClick={() => void handleConfirmUnlock()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                {unlockingDate
                  ? "Unlocking..."
                  : `Spend ${MISSED_DAY_UNLOCK_COST} Coins & Play`}
              </button>
            </div>
          </div>
        )}

        {unlockError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {unlockError}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-4 border-t border-zinc-800 pt-3 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Solved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-zinc-200" />
            Today
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-400" />
            Unlocked Past Day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
            Missed (Unlock for {MISSED_DAY_UNLOCK_COST}c)
          </span>
        </div>
      </section>

      {/* Streak Milestones & Monthly Perfection Badges */}
      <section className="rounded-2xl border border-zinc-800 bg-[#121215] p-5 shadow-xl">
        <h2 className="text-base font-bold text-zinc-50">
          Milestones &amp; Badges
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Earn monthly perfection badges or hit 30–365 day milestones.
        </p>

        <div className="mt-4 space-y-5">
          <BadgeGrid title="Milestone Achievements" badges={milestoneBadges} />
          {monthlyBadges.length > 0 && (
            <BadgeGrid title="Monthly Perfection" badges={monthlyBadges} />
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

function BadgeGrid({
  title,
  badges,
}: {
  title: string;
  badges: BadgeDto[];
}) {
  return (
    <div>
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {title}
      </h3>
      <div className="space-y-2">
        {badges.map((badge) => {
          const pct = Math.min(
            100,
            Math.round((badge.progress / Math.max(1, badge.target)) * 100),
          );
          return (
            <div
              key={badge.badgeCode}
              className={`rounded-xl border p-3 ${
                badge.unlocked
                  ? "border-emerald-500/35 bg-emerald-500/[0.08]"
                  : "border-zinc-800 bg-zinc-900/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award
                    className={`h-3.5 w-3.5 ${
                      badge.unlocked ? "text-emerald-300" : "text-zinc-400"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-zinc-100">
                    {badge.label}
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                  {badge.progress}/{badge.target}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full rounded-full ${
                    badge.unlocked ? "bg-emerald-400" : "bg-zinc-600"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
