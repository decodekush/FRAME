import type {
  AttributeComparison,
  AttributeStatus,
  DeducedClues,
  DirectionHint,
  GuessEvaluation,
  MovieDto,
} from "./types.js";

export const MAX_GUESSES = 10;
export const LAUNCH_DATE_UTC = "2026-09-06";

const YEAR_CLOSE_THRESHOLD = 5;
const CRITICS_CLOSE_THRESHOLD = 0.8;
const BOX_OFFICE_CLOSE_RATIO = 0.25;
const BOX_OFFICE_CLOSE_MIN_USD = 25_000_000;

const MPAA_ORDER = new Map<string, number>([
  ["G", 0],
  ["PG", 1],
  ["PG-13", 2],
  ["R", 3],
  ["NC-17", 4],
]);

const STUDIO_PARENT_GROUPS: ReadonlyArray<readonly string[]> = [
  [
    "walt disney pictures",
    "disney",
    "pixar",
    "marvel studios",
    "lucasfilm",
    "20th century studios",
    "20th century fox",
    "searchlight pictures",
  ],
  [
    "warner bros",
    "warner bros. pictures",
    "new line cinema",
    "dc studios",
    "castle rock entertainment",
  ],
  [
    "universal pictures",
    "focus features",
    "dreamworks animation",
    "dreamworks pictures",
    "illumination",
    "blumhouse productions",
  ],
  [
    "sony pictures",
    "columbia pictures",
    "tristar pictures",
    "sony pictures animation",
    "screen gems",
  ],
  ["paramount pictures", "miramax", "nickelodeon movies"],
  ["lionsgate", "summit entertainment"],
  ["mgm", "metro-goldwyn-mayer", "united artists", "amazon mgm studios"],
  ["a24"],
  ["netflix"],
  ["apple original films"],
  ["studio ghibli", "toho"],
  ["yash raj films", "yrf"],
  ["dharma productions"],
  ["red chillies entertainment"],
  ["excel entertainment", "tiger baby"],
  ["maddock films"],
  ["rajkumar hirani films", "vinod chopra films", "aamir khan productions"],
  ["t-series", "bhansali productions"],
];

function getStudioParentGroup(studio: string): number {
  const normalized = studio.trim().toLowerCase();
  for (let i = 0; i < STUDIO_PARENT_GROUPS.length; i += 1) {
    const group = STUDIO_PARENT_GROUPS[i];
    if (group && group.some((member) => normalized.includes(member))) {
      return i;
    }
  }
  return -1;
}

/**
 * Formats a UTC Date as YYYY-MM-DD.
 */
export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Parses a strict YYYY-MM-DD string into a UTC midnight Date.
 */
export function parseUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Returns the 1-indexed daily puzzle number relative to the launch date.
 */
export function computePuzzleNumber(dateStr: string): number {
  const launch = parseUtcDate(LAUNCH_DATE_UTC).getTime();
  const target = parseUtcDate(dateStr).getTime();
  const diffDays = Math.floor((target - launch) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

/**
 * Formats a box office gross USD value into a compact human-readable string.
 */
export function formatBoxOffice(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return "$0";
  if (usd >= 1_000_000_000) {
    return `$${(usd / 1_000_000_000).toFixed(2)}B`;
  }
  if (usd >= 1_000_000) {
    return `$${(usd / 1_000_000).toFixed(1)}M`;
  }
  if (usd >= 1_000) {
    return `$${Math.round(usd / 1_000)}K`;
  }
  return `$${Math.round(usd)}`;
}

function compareListAttribute(
  guessList: readonly string[],
  targetList: readonly string[],
): { status: AttributeStatus; matchedItems: string[] } {
  const targetMap = new Map<string, string>();
  for (const item of targetList) {
    targetMap.set(item.trim().toLowerCase(), item);
  }

  const matchedItems: string[] = [];
  const guessNormalized = new Set<string>();
  for (const item of guessList) {
    const norm = item.trim().toLowerCase();
    guessNormalized.add(norm);
    if (targetMap.has(norm)) {
      matchedItems.push(item);
    }
  }

  const isExact =
    guessNormalized.size === targetMap.size &&
    matchedItems.length === targetMap.size &&
    targetMap.size > 0;

  if (isExact) {
    return { status: "exact", matchedItems };
  }
  if (matchedItems.length > 0) {
    return { status: "close", matchedItems };
  }
  return { status: "miss", matchedItems: [] };
}

function compareNumeric(
  guess: number,
  target: number,
  isExact: boolean,
  isClose: boolean,
): { status: AttributeStatus; direction: DirectionHint } {
  if (isExact) {
    return { status: "exact", direction: "none" };
  }
  const direction: DirectionHint = target > guess ? "higher" : "lower";
  return {
    status: isClose ? "close" : "miss",
    direction,
  };
}

function compareContentRating(
  guessRating: string,
  targetRating: string,
): { status: AttributeStatus; direction: DirectionHint; detail?: string } {
  const gNorm = guessRating.trim().toUpperCase();
  const tNorm = targetRating.trim().toUpperCase();
  if (gNorm === tNorm) {
    return { status: "exact", direction: "none" };
  }

  const gOrd = MPAA_ORDER.get(gNorm);
  const tOrd = MPAA_ORDER.get(tNorm);
  if (gOrd !== undefined && tOrd !== undefined) {
    const diff = Math.abs(gOrd - tOrd);
    const direction: DirectionHint = tOrd > gOrd ? "higher" : "lower";
    return {
      status: diff === 1 ? "close" : "miss",
      direction,
      detail:
        direction === "higher" ? "Target rating is stricter" : "Target rating is milder",
    };
  }

  return { status: "miss", direction: "none" };
}

/**
 * Evaluates a guessed movie against the secret target movie across all 8 Spotle-style attributes.
 */
export function evaluateGuess(
  guess: MovieDto,
  target: MovieDto,
): GuessEvaluation {
  const yearDiff = Math.abs(guess.releaseYear - target.releaseYear);
  const yearEval = compareNumeric(
    guess.releaseYear,
    target.releaseYear,
    yearDiff === 0,
    yearDiff <= YEAR_CLOSE_THRESHOLD,
  );

  const genresEval = compareListAttribute(guess.genres, target.genres);

  const boxOfficeDiff = Math.abs(guess.boxOffice - target.boxOffice);
  const boxOfficeMargin = Math.max(
    target.boxOffice * BOX_OFFICE_CLOSE_RATIO,
    BOX_OFFICE_CLOSE_MIN_USD,
  );
  const boxOfficeEval = compareNumeric(
    guess.boxOffice,
    target.boxOffice,
    guess.boxOffice === target.boxOffice,
    boxOfficeDiff <= boxOfficeMargin,
  );

  const ratingEval = compareContentRating(
    guess.contentRating,
    target.contentRating,
  );

  const scoreDiff = Math.abs(guess.criticsScore - target.criticsScore);
  const scoreEval = compareNumeric(
    guess.criticsScore,
    target.criticsScore,
    scoreDiff < 0.05,
    scoreDiff <= CRITICS_CLOSE_THRESHOLD,
  );

  const guessStudioNorm = guess.studio.trim().toLowerCase();
  const targetStudioNorm = target.studio.trim().toLowerCase();
  let studioStatus: AttributeStatus = "miss";
  let studioDetail: string | undefined;
  if (guessStudioNorm === targetStudioNorm) {
    studioStatus = "exact";
  } else {
    const gGroup = getStudioParentGroup(guess.studio);
    const tGroup = getStudioParentGroup(target.studio);
    if (gGroup !== -1 && gGroup === tGroup) {
      studioStatus = "close";
      studioDetail = "Same parent studio";
    }
  }

  const guessDirectors = guess.director
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  const targetDirectors = target.director
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
  const directorEval = compareListAttribute(guessDirectors, targetDirectors);

  const castEval = compareListAttribute(guess.topCast, target.topCast);

  const attributes: AttributeComparison[] = [
    {
      key: "releaseYear",
      label: "Year",
      guessValue: guess.releaseYear,
      displayValue: String(guess.releaseYear),
      status: yearEval.status,
      direction: yearEval.direction,
    },
    {
      key: "genres",
      label: "Genres",
      guessValue: guess.genres,
      displayValue: guess.genres.join(", "),
      status: genresEval.status,
      direction: "none",
      matchedItems: genresEval.matchedItems,
    },
    {
      key: "boxOffice",
      label: "Box Office",
      guessValue: guess.boxOffice,
      displayValue: formatBoxOffice(guess.boxOffice),
      status: boxOfficeEval.status,
      direction: boxOfficeEval.direction,
    },
    {
      key: "contentRating",
      label: "Rating",
      guessValue: guess.contentRating,
      displayValue: guess.contentRating,
      status: ratingEval.status,
      direction: ratingEval.direction,
      detail: ratingEval.detail,
    },
    {
      key: "criticsScore",
      label: "Score",
      guessValue: guess.criticsScore,
      displayValue: guess.criticsScore.toFixed(1),
      status: scoreEval.status,
      direction: scoreEval.direction,
    },
    {
      key: "studio",
      label: "Studio",
      guessValue: guess.studio,
      displayValue: guess.studio,
      status: studioStatus,
      direction: "none",
      detail: studioDetail,
    },
    {
      key: "director",
      label: "Director",
      guessValue: guess.director,
      displayValue: guess.director,
      status: directorEval.status,
      direction: "none",
      matchedItems: directorEval.matchedItems,
    },
    {
      key: "topCast",
      label: "Top Cast",
      guessValue: guess.topCast,
      displayValue: guess.topCast.join(", "),
      status: castEval.status,
      direction: "none",
      matchedItems: castEval.matchedItems,
    },
  ];

  return {
    movie: guess,
    attributes,
    isCorrect: guess.id === target.id,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Aggregates known constraints across all guesses made so far in a session.
 */
export function deriveKnownClues(
  evaluations: readonly GuessEvaluation[],
): DeducedClues {
  let exactYear: number | null = null;
  let yearMin: number | null = null;
  let yearMax: number | null = null;
  let exactRating: string | null = null;
  let boxOfficeMin: number | null = null;
  let boxOfficeMax: number | null = null;
  let exactBoxOffice: number | null = null;
  let criticsMin: number | null = null;
  let criticsMax: number | null = null;
  let exactCritics: number | null = null;
  let exactStudio: string | null = null;
  let exactDirector: string | null = null;

  const matchedGenres = new Set<string>();
  const eliminatedGenres = new Set<string>();
  const matchedCast = new Set<string>();

  for (const evaluation of evaluations) {
    for (const attr of evaluation.attributes) {
      switch (attr.key) {
        case "releaseYear": {
          const val = Number(attr.guessValue);
          if (attr.status === "exact") {
            exactYear = val;
            yearMin = val;
            yearMax = val;
          } else if (attr.direction === "higher") {
            yearMin = yearMin === null ? val + 1 : Math.max(yearMin, val + 1);
          } else if (attr.direction === "lower") {
            yearMax = yearMax === null ? val - 1 : Math.min(yearMax, val - 1);
          }
          break;
        }
        case "boxOffice": {
          const val = Number(attr.guessValue);
          if (attr.status === "exact") {
            exactBoxOffice = val;
          } else if (attr.direction === "higher") {
            boxOfficeMin = boxOfficeMin === null ? val : Math.max(boxOfficeMin, val);
          } else if (attr.direction === "lower") {
            boxOfficeMax = boxOfficeMax === null ? val : Math.min(boxOfficeMax, val);
          }
          break;
        }
        case "criticsScore": {
          const val = Number(attr.guessValue);
          if (attr.status === "exact") {
            exactCritics = val;
          } else if (attr.direction === "higher") {
            criticsMin = criticsMin === null ? val : Math.max(criticsMin, val);
          } else if (attr.direction === "lower") {
            criticsMax = criticsMax === null ? val : Math.min(criticsMax, val);
          }
          break;
        }
        case "contentRating": {
          if (attr.status === "exact") {
            exactRating = String(attr.guessValue);
          }
          break;
        }
        case "studio": {
          if (attr.status === "exact") {
            exactStudio = String(attr.guessValue);
          }
          break;
        }
        case "director": {
          if (attr.status === "exact") {
            exactDirector = String(attr.guessValue);
          }
          break;
        }
        case "genres": {
          if (attr.matchedItems && attr.matchedItems.length > 0) {
            for (const g of attr.matchedItems) matchedGenres.add(g);
          }
          if (attr.status === "miss" && Array.isArray(attr.guessValue)) {
            for (const g of attr.guessValue) eliminatedGenres.add(g);
          }
          break;
        }
        case "topCast": {
          if (attr.matchedItems && attr.matchedItems.length > 0) {
            for (const actor of attr.matchedItems) matchedCast.add(actor);
          }
          break;
        }
      }
    }
  }

  for (const g of matchedGenres) {
    eliminatedGenres.delete(g);
  }

  return {
    exactYear,
    yearMin,
    yearMax,
    exactRating,
    boxOfficeMin,
    boxOfficeMax,
    exactBoxOffice,
    criticsMin,
    criticsMax,
    exactCritics,
    exactStudio,
    exactDirector,
    matchedGenres: Array.from(matchedGenres),
    eliminatedGenres: Array.from(eliminatedGenres),
    matchedCast: Array.from(matchedCast),
  };
}

/**
 * Generates a spoiler-free Wordle/Spotle emoji summary for sharing.
 */
export function generateShareGrid(
  puzzleNumber: number,
  evaluations: readonly GuessEvaluation[],
  maxGuesses: number,
  won: boolean,
): string {
  const scoreLabel = won ? `${evaluations.length}/${maxGuesses}` : `X/${maxGuesses}`;
  const header = `Frames #${puzzleNumber} — ${scoreLabel}`;

  const rows = evaluations.map((evaluation) =>
    evaluation.attributes
      .map((attr) => {
        if (attr.status === "exact") return "🟩";
        if (attr.status === "close") return "🟨";
        return "⬛";
      })
      .join(""),
  );

  return [header, "", ...rows].join("\n");
}
