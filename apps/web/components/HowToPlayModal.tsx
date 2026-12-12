"use client";

import { ModalDialog } from "./ModalDialog";

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ isOpen, onClose }: HowToPlayModalProps) {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title="How to Play Frames">
      <div className="space-y-4 text-sm text-zinc-300">
        <p>
          Guess today&apos;s secret film in{" "}
          <strong className="text-white">10 tries</strong>. Every movie you
          submit reveals how closely it matches the target across 8 cinema
          attributes.
        </p>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Tile Indicators
          </h3>
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3">
            <p className="font-semibold text-emerald-200">
              ✓ Green — Exact Match
            </p>
            <p className="mt-0.5 text-xs text-zinc-300">
              The attribute matches the secret movie exactly.
            </p>
          </div>
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/12 p-3">
            <p className="font-semibold text-amber-200">
              ~ / ↑ / ↓ Gold — Close or Partial Match
            </p>
            <p className="mt-0.5 text-xs text-zinc-300">
              Year within 5 years, Score within 0.8, Box Office within 25% (or
              $25M), adjacent MPAA rating, shared genre/cast, or same parent
              studio conglomerate.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p className="font-semibold text-zinc-200">
              ✕ / ↑ / ↓ Charcoal — Miss
            </p>
            <p className="mt-0.5 text-xs text-zinc-400">
              No direct match. Directional arrows (↑ Higher / ↓ Lower) still
              guide numeric attributes and MPAA rating intensity.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-xs text-zinc-200">
          <p className="font-semibold text-zinc-100">
            Daily Mode · Coins · Badges
          </p>
          <p className="mt-1 text-zinc-400">
            Only one official puzzle goes live each day. Sign in to earn{" "}
            <strong className="text-zinc-200">+10 coins</strong> per daily solve,
            spend <strong className="text-zinc-200">70 coins</strong> on your
            calendar to unlock missed past days, and use fewer progressive hints
            to win leaderboard tie-breakers.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 text-xs text-zinc-400">
          <strong className="text-zinc-200">Keyboard Tips:</strong> Press{" "}
          <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-zinc-200">
            /
          </kbd>{" "}
          to jump to search, use{" "}
          <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-zinc-200">
            ↑
          </kbd>{" "}
          /{" "}
          <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-zinc-200">
            ↓
          </kbd>{" "}
          to browse results, and{" "}
          <kbd className="rounded border border-zinc-700 bg-zinc-800 px-1 py-0.5 font-mono text-zinc-200">
            Enter
          </kbd>{" "}
          to submit.
        </div>
      </div>
    </ModalDialog>
  );
}
