"use client";

import { ModalDialog } from "./ModalDialog";

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ isOpen, onClose }: HowToPlayModalProps) {
  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title="How to Play Frames">
      <div className="space-y-4 text-sm text-slate-300">
        <p>
          Guess today&apos;s secret film in{" "}
          <strong className="text-amber-300">10 tries</strong>. Every movie you
          submit reveals how closely it matches the target across 8 cinema
          attributes.
        </p>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Tile Indicators
          </h3>
          <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3">
            <p className="font-semibold text-emerald-200">
              ✓ Green — Exact Match
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              The attribute matches the secret movie exactly.
            </p>
          </div>
          <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3">
            <p className="font-semibold text-amber-200">
              ~ / ↑ / ↓ Amber — Close or Partial Match
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              Year within 5 years, Score within 0.8, Box Office within 25% (or
              $25M), adjacent MPAA rating, shared genre/cast, or same parent
              studio conglomerate.
            </p>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-800/80 p-3">
            <p className="font-semibold text-slate-200">
              ✕ / ↑ / ↓ Slate — Miss
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              No direct match. Directional arrows (↑ Higher / ↓ Lower) still
              guide numeric attributes and MPAA rating intensity.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-400">
          <strong className="text-slate-200">Keyboard Tips:</strong> Press{" "}
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-slate-200">
            /
          </kbd>{" "}
          to jump to search, use{" "}
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-slate-200">
            ↑
          </kbd>{" "}
          /{" "}
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-slate-200">
            ↓
          </kbd>{" "}
          to browse results, and{" "}
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1 py-0.5 font-mono text-slate-200">
            Enter
          </kbd>{" "}
          to submit.
        </div>
      </div>
    </ModalDialog>
  );
}
