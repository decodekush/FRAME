import { PrismaClient, type Movie, type DailyPuzzle, Prisma } from "@prisma/client";
import {
  normalizeTitle,
  type MovieDto,
  type MovieSearchItem,
} from "@repo/shared";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export { Prisma, PrismaClient };
export type { Movie, DailyPuzzle };

export function toMovieDto(movie: Movie): MovieDto {
  return {
    id: movie.id,
    title: movie.title,
    normalizedTitle: movie.normalizedTitle || normalizeTitle(movie.title),
    genres: movie.genres,
    releaseYear: movie.releaseYear,
    boxOffice: Number(movie.boxOffice),
    contentRating: movie.contentRating,
    criticsScore: movie.criticsScore,
    studio: movie.studio,
    topCast: movie.topCast,
    director: movie.director,
    runtimeMinutes: movie.runtimeMinutes,
    popularity: movie.popularity,
  };
}

export function toMovieSearchItem(movie: Movie): MovieSearchItem {
  return {
    id: movie.id,
    title: movie.title,
    normalizedTitle: movie.normalizedTitle || normalizeTitle(movie.title),
    releaseYear: movie.releaseYear,
    director: movie.director,
    genres: movie.genres,
    contentRating: movie.contentRating,
    popularity: movie.popularity,
  };
}

/**
 * Ensures PostgreSQL pg_trgm and text_pattern_ops indexes exist for <50ms search.
 */
export async function ensureSearchIndexes(
  client: PrismaClient = db,
): Promise<void> {
  await client.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
  await client.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "Movie_normalizedTitle_trgm_idx" ON "Movie" USING gin ("normalizedTitle" gin_trgm_ops);`,
  );
  await client.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "Movie_normalizedTitle_prefix_idx" ON "Movie" ("normalizedTitle" text_pattern_ops);`,
  );
}
