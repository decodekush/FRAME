"use client";

import { useMemo } from "react";
import {
  deriveKnownClues,
  formatBoxOffice,
  type GuessEvaluation,
} from "@repo/shared";

interface ClueSummaryBarProps {
  evaluations: readonly GuessEvaluation[];
}

export function ClueSummaryBar({ evaluations }: ClueSummaryBarProps) {
  const clues = useMemo(() => deriveKnownClues(evaluations), [evaluations]);

  if (evaluations.length === 0) {
    return null;
  }

  const chips: Array<{ label: string; value: string; confirmed: boolean }> = [];

  if (clues.exactYear !== null) {
    chips.push({ label: "Year", value: String(clues.exactYear), confirmed: true });
  } else if (clues.yearMin !== null || clues.yearMax !== null) {
    const min = clues.yearMin ?? "1930";
    const max = clues.yearMax ?? "2026";
    chips.push({ label: "Year", value: `${min}–${max}`, confirmed: false });
  }

  if (clues.exactRating) {
    chips.push({ label: "Rating", value: clues.exactRating, confirmed: true });
  }

  if (clues.exactBoxOffice !== null) {
    chips.push({
      label: "Box Office",
      value: formatBoxOffice(clues.exactBoxOffice),
      confirmed: true,
    });
  } else if (clues.boxOfficeMin !== null || clues.boxOfficeMax !== null) {
    const parts: string[] = [];
    if (clues.boxOfficeMin !== null) {
      parts.push(`>${formatBoxOffice(clues.boxOfficeMin)}`);
    }
    if (clues.boxOfficeMax !== null) {
      parts.push(`<${formatBoxOffice(clues.boxOfficeMax)}`);
    }
    chips.push({
      label: "Box Office",
      value: parts.join(" & "),
      confirmed: false,
    });
  }

  if (clues.exactCritics !== null) {
    chips.push({
      label: "Score",
      value: clues.exactCritics.toFixed(1),
      confirmed: true,
    });
  } else if (clues.criticsMin !== null || clues.criticsMax !== null) {
    const min = clues.criticsMin !== null ? clues.criticsMin.toFixed(1) : "0";
    const max = clues.criticsMax !== null ? clues.criticsMax.toFixed(1) : "10";
    chips.push({ label: "Score", value: `${min}–${max}`, confirmed: false });
  }

  if (clues.matchedGenres.length > 0) {
    chips.push({
      label: "Genres",
      value: clues.matchedGenres.join(", "),
      confirmed: true,
    });
  }

  if (clues.exactStudio) {
    chips.push({ label: "Studio", value: clues.exactStudio, confirmed: true });
  }

  if (clues.exactDirector) {
    chips.push({
      label: "Director",
      value: clues.exactDirector,
      confirmed: true,
    });
  }

  if (clues.matchedCast.length > 0) {
    chips.push({
      label: "Cast",
      value: clues.matchedCast.join(", "),
      confirmed: true,
    });
  }

  if (chips.length === 0) return null;

  return (
    <section
      aria-label="Deduced clues summary"
      className="rounded-xl border border-zinc-800 bg-[#121215] px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Known Clues
        </span>
        {chips.map((chip) => (
          <span
            key={chip.label}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs ring-1 ring-inset ${
              chip.confirmed
                ? "bg-emerald-500/15 text-emerald-100 ring-emerald-500/35"
                : "bg-amber-500/12 text-amber-100 ring-amber-400/30"
            }`}
          >
            <span className="font-semibold text-zinc-300">{chip.label}:</span>
            <span className="font-medium">{chip.value}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
