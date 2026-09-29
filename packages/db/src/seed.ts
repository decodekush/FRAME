import {
  LAUNCH_DATE_UTC,
  computePuzzleNumber,
  formatUtcDate,
  normalizeTitle,
  parseUtcDate,
} from "@repo/shared";
import { db, ensureSearchIndexes } from "./index.js";
import { CURATED_MOVIES, type SeedMovieInput } from "./data/curated-movies.js";
import { generateCatalogMovies } from "./data/catalog-generator.js";

export const TARGET_CATALOG_SIZE = 10_500;
const BATCH_SIZE = 1000;

export function buildFullMovieCatalog(
  targetSize: number = TARGET_CATALOG_SIZE,
): SeedMovieInput[] {
  const existingKeys = new Set<string>(
    CURATED_MOVIES.map((m) => `${m.title.toLowerCase()}::${m.releaseYear}`),
  );
  const generatedNeeded = Math.max(0, targetSize - CURATED_MOVIES.length);
  const generated = generateCatalogMovies(generatedNeeded, existingKeys);
  return [...CURATED_MOVIES, ...generated];
}

export async function seedDatabase(
  targetSize: number = TARGET_CATALOG_SIZE,
): Promise<{ totalMovies: number; totalPuzzles: number }> {
  await ensureSearchIndexes(db);

  const catalog = buildFullMovieCatalog(targetSize);

  for (let i = 0; i < catalog.length; i += BATCH_SIZE) {
    const chunk = catalog.slice(i, i + BATCH_SIZE).map((movie) => ({
      title: movie.title,
      normalizedTitle: normalizeTitle(movie.title),
      genres: movie.genres,
      releaseYear: movie.releaseYear,
      boxOffice: BigInt(movie.boxOffice),
      contentRating: movie.contentRating,
      criticsScore: movie.criticsScore,
      studio: movie.studio,
      topCast: movie.topCast,
      director: movie.director,
      runtimeMinutes: movie.runtimeMinutes,
      popularity: movie.popularity,
    }));

    await db.movie.createMany({
      data: chunk,
      skipDuplicates: true,
    });
  }

  // Fetch curated movies for assigning memorable daily puzzles
  const curatedTitles = CURATED_MOVIES.map((m) => m.title);
  const curatedRows = await db.movie.findMany({
    where: { title: { in: curatedTitles } },
    orderBy: [{ popularity: "desc" }, { title: "asc" }],
    select: { id: true, title: true },
  });

  if (curatedRows.length > 0) {
    const start = parseUtcDate(LAUNCH_DATE_UTC).getTime();
    const totalDays = 150; // Covers Sep 6, 2026 through early Feb 2027

    const puzzleRows: Array<{
      puzzleNumber: number;
      date: Date;
      movieId: string;
    }> = [];

    for (let offset = 0; offset < totalDays; offset += 1) {
      const puzzleDate = new Date(start + offset * 86_400_000);
      const dateStr = formatUtcDate(puzzleDate);
      const puzzleNumber = computePuzzleNumber(dateStr);
      const chosen = curatedRows[offset % curatedRows.length]!;
      puzzleRows.push({
        puzzleNumber,
        date: puzzleDate,
        movieId: chosen.id,
      });
    }

    await db.dailyPuzzle.createMany({
      data: puzzleRows,
      skipDuplicates: true,
    });
  }

  const [totalMovies, totalPuzzles] = await Promise.all([
    db.movie.count(),
    db.dailyPuzzle.count(),
  ]);

  return { totalMovies, totalPuzzles };
}

const isExecutedDirectly =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") || process.argv[1].endsWith("seed.js"));

if (isExecutedDirectly) {
  seedDatabase()
    .then((summary) => {
      console.log(
        `Seeded database: ${summary.totalMovies} movies, ${summary.totalPuzzles} daily puzzles.`,
      );
      return db.$disconnect();
    })
    .catch(async (err) => {
      console.error("Failed to seed database:", err);
      await db.$disconnect();
      process.exit(1);
    });
}
