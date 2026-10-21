import {
  MAX_GUESSES,
  computePuzzleNumber,
  formatUtcDate,
  type DailyPuzzleSummary,
} from "@repo/shared";
import { FramesGame } from "../components/FramesGame";
import { fetchDailyPuzzle } from "../lib/api-client";

export const dynamic = "force-dynamic";

async function loadInitialPuzzle(
  todayDate: string,
): Promise<DailyPuzzleSummary> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);

  try {
    return await fetchDailyPuzzle(todayDate, controller.signal);
  } catch {
    return {
      puzzleNumber: computePuzzleNumber(todayDate),
      date: todayDate,
      maxGuesses: MAX_GUESSES,
      attributeCount: 8,
      totalCatalogCount: 10500,
      stats: {
        plays: 0,
        wins: 0,
        winRate: 0,
        avgGuesses: 0,
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export default async function HomePage() {
  const todayDate = formatUtcDate(new Date());
  const initialPuzzle = await loadInitialPuzzle(todayDate);

  return <FramesGame initialPuzzle={initialPuzzle} todayDate={todayDate} />;
}
