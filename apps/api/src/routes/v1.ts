import { createHash } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { db, toMovieDto } from "@repo/db";
import {
  archiveQuerySchema,
  dailyPuzzleQuerySchema,
  guessSubmissionSchema,
  movieIdParamSchema,
  searchQuerySchema,
  type ArchiveQueryInput,
  type GuessSubmissionInput,
  type SearchQueryInput,
} from "@repo/shared";
import { HttpError } from "../middleware/requestContext.js";
import { validateRequest, type ValidatedLocals } from "../middleware/validate.js";
import { movieSearchIndex } from "../services/movieSearchIndex.js";
import {
  getArchivePuzzles,
  getDailyPuzzleSummary,
  submitGuess,
} from "../services/puzzleService.js";

export const v1Router: Router = Router();

v1Router.get("/health", async (_req: Request, res: Response) => {
  await db.$queryRaw`SELECT 1`;
  const catalogCount = movieSearchIndex.isLoaded
    ? movieSearchIndex.catalogCount
    : await db.movie.count();

  res.setHeader("Cache-Control", "no-store");
  res.json({
    status: "ok",
    catalogCount,
    indexLoaded: movieSearchIndex.isLoaded,
    timestamp: new Date().toISOString(),
  });
});

v1Router.get(
  "/movies/search",
  validateRequest({ query: searchQuerySchema }),
  async (req: Request, res: Response) => {
    const { query } = res.locals.validated as ValidatedLocals<SearchQueryInput>;
    await movieSearchIndex.ensureLoaded();

    const payload = movieSearchIndex.search(query);
    const etag = `"${createHash("sha1")
      .update(
        `${payload.normalizedQuery}:${payload.totalMatches}:${payload.results.map((r) => r.id).join(",")}`,
      )
      .digest("base64url")}"`;

    res.setHeader(
      "Cache-Control",
      "public, max-age=60, stale-while-revalidate=300",
    );
    res.setHeader("ETag", etag);
    res.setHeader("X-Search-Latency-Ms", String(payload.latencyMs));

    if (req.headers["if-none-match"] === etag) {
      res.status(304).end();
      return;
    }

    res.json(payload);
  },
);

v1Router.get(
  "/movies/:id",
  validateRequest({ params: movieIdParamSchema }),
  async (_req: Request, res: Response) => {
    const { params } = res.locals.validated as ValidatedLocals<
      unknown,
      { id: string }
    >;

    const movie = await db.movie.findUnique({ where: { id: params.id } });
    if (!movie) {
      throw new HttpError(
        404,
        "MOVIE_NOT_FOUND",
        `No movie found with id '${params.id}'`,
      );
    }

    res.setHeader("Cache-Control", "public, max-age=300");
    res.json(toMovieDto(movie));
  },
);

v1Router.get(
  "/puzzle/daily",
  validateRequest({ query: dailyPuzzleQuerySchema }),
  async (_req: Request, res: Response) => {
    const { query } = res.locals.validated as ValidatedLocals<{
      date?: string;
    }>;

    const summary = await getDailyPuzzleSummary(
      query.date,
      movieSearchIndex.isLoaded ? movieSearchIndex.catalogCount : undefined,
    );

    res.setHeader(
      "Cache-Control",
      "public, max-age=30, stale-while-revalidate=120",
    );
    res.json(summary);
  },
);

v1Router.get(
  "/puzzle/archive",
  validateRequest({ query: archiveQuerySchema }),
  async (_req: Request, res: Response) => {
    const { query } = res.locals.validated as ValidatedLocals<ArchiveQueryInput>;
    const archive = await getArchivePuzzles(query.page, query.pageSize);
    res.setHeader("Cache-Control", "public, max-age=60");
    res.json(archive);
  },
);

v1Router.post(
  "/guesses",
  validateRequest({ body: guessSubmissionSchema }),
  async (_req: Request, res: Response) => {
    const { body } = res.locals.validated as ValidatedLocals<
      unknown,
      unknown,
      GuessSubmissionInput
    >;

    const result = await submitGuess(body);
    res.setHeader("Cache-Control", "no-store");
    res.json(result);
  },
);
