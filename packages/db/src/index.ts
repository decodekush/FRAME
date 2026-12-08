import {
  PrismaClient,
  type Account,
  type DailyPuzzle,
  type Movie,
  type PuzzleAttempt,
  type Session,
  type User,
  type UserBadge,
  Prisma,
} from "@prisma/client";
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
export type {
  Account,
  DailyPuzzle,
  Movie,
  PuzzleAttempt,
  Session,
  User,
  UserBadge,
};

export function resolveMoviePosterUrl(
  id: string,
  posterUrl?: string | null,
): string {
  return posterUrl && posterUrl.trim().length > 0
    ? posterUrl
    : `/api/v1/movies/${id}/poster`;
}

export function toMovieDto(movie: Movie): MovieDto {
  return {
    id: movie.id,
    title: movie.title,
    normalizedTitle: movie.normalizedTitle || normalizeTitle(movie.title),
    industry: movie.industry || "Hollywood",
    posterUrl: resolveMoviePosterUrl(movie.id, movie.posterUrl),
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

export function toMovieSearchItem(
  movie: Pick<
    Movie,
    | "id"
    | "title"
    | "normalizedTitle"
    | "industry"
    | "posterUrl"
    | "releaseYear"
    | "director"
    | "genres"
    | "contentRating"
    | "popularity"
  >,
): MovieSearchItem {
  return {
    id: movie.id,
    title: movie.title,
    normalizedTitle: movie.normalizedTitle || normalizeTitle(movie.title),
    industry: movie.industry || "Hollywood",
    posterUrl: resolveMoviePosterUrl(movie.id, movie.posterUrl),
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
