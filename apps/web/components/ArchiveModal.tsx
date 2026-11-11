"use client";

import { useEffect, useState } from "react";
import type { ArchivePuzzleItem } from "@repo/shared";
import { fetchArchivePuzzles } from "../lib/api-client";
import { loadStoredGame } from "../lib/storage";
import { ModalDialog } from "./ModalDialog";

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDate: string;
  onSelectDate: (date: string) => void;
}

export function ArchiveModal({
  isOpen,
  onClose,
  activeDate,
  onSelectDate,
}: ArchiveModalProps) {
  const [items, setItems] = useState<ArchivePuzzleItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();

    fetchArchivePuzzles(1, 24, controller.signal)
      .then((res) => {
        setItems(res.items);
        setError(null);
        setIsLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(
          err instanceof Error ? err.message : "Failed to load archive",
        );
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [isOpen]);

  return (
    <ModalDialog isOpen={isOpen} onClose={onClose} title="Puzzle Archive">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          Select any past daily puzzle to play or review your previous attempts.
        </p>

        {isLoading && (
          <p className="py-6 text-center text-sm text-slate-400">
            Loading archive puzzles...
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}

        {!isLoading && !error && (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {items.map((item) => {
              const saved = loadStoredGame(item.date);
              const isCurrent = item.date === activeDate;
              let statusLabel = "Unplayed";
              let statusClass = "text-slate-400";
              if (saved?.won) {
                statusLabel = `Solved ${saved.evaluations.length}/10`;
                statusClass = "text-emerald-300";
              } else if (saved?.isGameOver) {
                statusLabel = "Missed";
                statusClass = "text-rose-300";
              } else if (saved && saved.evaluations.length > 0) {
                statusLabel = `In progress (${saved.evaluations.length}/10)`;
                statusClass = "text-amber-300";
              }

              return (
                <li key={item.date}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(item.date);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isCurrent
                        ? "border-amber-400 bg-amber-400/15"
                        : "border-slate-800 bg-slate-900/90 hover:border-slate-700 hover:bg-slate-800"
                    }`}
                  >
                    <div>
                      <div className="font-mono text-sm font-semibold text-slate-100">
                        Frames #{item.puzzleNumber}
                      </div>
                      <div className="text-xs text-slate-400">{item.date}</div>
                    </div>
                    <span className={`text-xs font-medium ${statusClass}`}>
                      {statusLabel}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalDialog>
  );
}
