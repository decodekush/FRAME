import { createHash, randomBytes } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { db, toMovieDto } from "@repo/db";
import {
  archiveQuerySchema,
  calendarQuerySchema,
  dailyPuzzleQuerySchema,
  devAuthLoginSchema,
  guessSubmissionSchema,
  movieIdParamSchema,
  requestHintSchema,
  searchQuerySchema,
  unlockMissedDaySchema,
  type ArchiveQueryInput,
  type AuthUserDto,
  type CalendarQueryInput,
  type DevAuthLoginInput,
  type GuessSubmissionInput,
  type RequestHintInput,
  type SearchQueryInput,
  type UnlockMissedDayInput,
} from "@repo/shared";
import { loadConfig } from "../config/env.js";
import {
  attachAuthMiddleware,
  requireAuthMiddleware,
} from "../middleware/auth.js";
import { HttpError } from "../middleware/requestContext.js";
import { validateRequest, type ValidatedLocals } from "../middleware/validate.js";
import {
  OAUTH_STATE_COOKIE_NAME,
  buildGithubAuthorizeUrl,
  buildGoogleAuthorizeUrl,
  clearSessionFromRequest,
  createSessionAndSetCookie,
  exchangeGithubCodeForProfile,
  exchangeGoogleCodeForProfile,
  parseCookieHeader,
  upsertOAuthUser,
} from "../services/authService.js";
import {
  getCalendarMonth,
  getLeaderboard,
  getUserDashboard,
  unlockMissedDay,
} from "../services/gamificationService.js";
import { movieSearchIndex } from "../services/movieSearchIndex.js";
import { renderMoviePosterSvg } from "../services/posterService.js";
import {
  getArchivePuzzles,
  getDailyPuzzleSummary,
  requestHintForPuzzle,
  submitGuess,
} from "../services/puzzleService.js";

export const v1Router: Router = Router();

v1Router.use(attachAuthMiddleware);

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

// ==================== Authentication (Google / GitHub OAuth + Local Dev Fallback) ====================

v1Router.get("/auth/me", (_req: Request, res: Response) => {
  const config = loadConfig();
  const user = (res.locals.authUser as AuthUserDto | null | undefined) ?? null;

  res.setHeader("Cache-Control", "no-store");
  res.json({
    user,
    oauthProviders: {
      googleConfigured: Boolean(
        config.googleClientId && config.googleClientSecret,
      ),
      githubConfigured: Boolean(
        config.githubClientId && config.githubClientSecret,
      ),
      devFallbackEnabled: config.allowDevAuthFallback,
    },
  });
});

v1Router.get("/auth/google", (_req: Request, res: Response) => {
  const config = loadConfig();
  if (!config.googleClientId || !config.googleClientSecret) {
    throw new HttpError(
      501,
      "OAUTH_NOT_CONFIGURED",
      "Google OAuth credentials are not configured on this server.",
    );
  }
  const state = randomBytes(16).toString("hex");
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
    path: "/",
  });
  res.redirect(buildGoogleAuthorizeUrl(config, state));
});

v1Router.get("/auth/google/callback", async (req: Request, res: Response) => {
  const config = loadConfig();
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookies = parseCookieHeader(req.headers.cookie);
  const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];

  res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: "/" });

  if (!code || !state || !expectedState || state !== expectedState) {
    res.redirect(`${config.appBaseUrl}/?authError=invalid_oauth_state`);
    return;
  }

  try {
    const profile = await exchangeGoogleCodeForProfile(config, code);
    const user = await upsertOAuthUser({
      provider: "google",
      ...profile,
    });
    await createSessionAndSetCookie(user.id, res, config);
    res.redirect(`${config.appBaseUrl}/`);
  } catch {
    res.redirect(`${config.appBaseUrl}/?authError=google_oauth_failed`);
  }
});

v1Router.get("/auth/github", (_req: Request, res: Response) => {
  const config = loadConfig();
  if (!config.githubClientId || !config.githubClientSecret) {
    throw new HttpError(
      501,
      "OAUTH_NOT_CONFIGURED",
      "GitHub OAuth credentials are not configured on this server.",
    );
  }
  const state = randomBytes(16).toString("hex");
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 10 * 60 * 1000,
    path: "/",
  });
  res.redirect(buildGithubAuthorizeUrl(config, state));
});

v1Router.get("/auth/github/callback", async (req: Request, res: Response) => {
  const config = loadConfig();
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookies = parseCookieHeader(req.headers.cookie);
  const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];

  res.clearCookie(OAUTH_STATE_COOKIE_NAME, { path: "/" });

  if (!code || !state || !expectedState || state !== expectedState) {
    res.redirect(`${config.appBaseUrl}/?authError=invalid_oauth_state`);
    return;
  }

  try {
    const profile = await exchangeGithubCodeForProfile(config, code);
    const user = await upsertOAuthUser({
      provider: "github",
      ...profile,
    });
    await createSessionAndSetCookie(user.id, res, config);
    res.redirect(`${config.appBaseUrl}/`);
  } catch {
    res.redirect(`${config.appBaseUrl}/?authError=github_oauth_failed`);
  }
});

v1Router.post(
  "/auth/dev-login",
  validateRequest({ body: devAuthLoginSchema }),
  async (_req: Request, res: Response) => {
    const config = loadConfig();
    if (!config.allowDevAuthFallback) {
      throw new HttpError(
        403,
        "DEV_AUTH_DISABLED",
        "Fallback login is disabled in production; configure Google or GitHub OAuth credentials.",
      );
    }

    const { body } = res.locals.validated as ValidatedLocals<
      unknown,
      unknown,
      DevAuthLoginInput
    >;

    const email = (
      body.email ??
      (body.provider === "google"
        ? "player.google@frames.local"
        : "player.github@frames.local")
    ).toLowerCase();
    const name =
      body.name ??
      (body.provider === "google" ? "Google Cinephile" : "GitHub Cinephile");

    const user = await upsertOAuthUser({
      provider: body.provider,
      providerAccountId: `dev_${body.provider}_${email}`,
      email,
      name,
    });

    await createSessionAndSetCookie(user.id, res, config);
    res.setHeader("Cache-Control", "no-store");
    res.json({ user });
  },
);

v1Router.post("/auth/logout", async (req: Request, res: Response) => {
  const config = loadConfig();
  await clearSessionFromRequest(req, res, config);
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true });
});

// ==================== Movie Search, Posters & Catalog ====================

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
  "/movies/:id/poster",
  validateRequest({ params: movieIdParamSchema }),
  async (req: Request, res: Response) => {
    const { params } = res.locals.validated as ValidatedLocals<
      unknown,
      { id: string }
    >;

    const movie = await db.movie.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        title: true,
        industry: true,
        genres: true,
        releaseYear: true,
        criticsScore: true,
        contentRating: true,
      },
    });

    if (!movie) {
      throw new HttpError(
        404,
        "MOVIE_NOT_FOUND",
        `No movie found with id '${params.id}'`,
      );
    }

    const svg = renderMoviePosterSvg(movie);
    const etag = `"${createHash("sha1").update(svg).digest("base64url")}"`;
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("ETag", etag);

    if (req.headers["if-none-match"] === etag) {
      res.status(304).end();
      return;
    }

    res.send(svg);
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

// ==================== Daily Puzzle, Hints & Guesses ====================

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
  "/puzzle/hint",
  validateRequest({ body: requestHintSchema }),
  async (req: Request, res: Response) => {
    const { body } = res.locals.validated as ValidatedLocals<
      unknown,
      unknown,
      RequestHintInput
    >;
    const authUser = res.locals.authUser as AuthUserDto | null | undefined;
    const rawGuestHints =
      typeof req.body?.currentHintsUsed === "number"
        ? req.body.currentHintsUsed
        : 0;

    const result = await requestHintForPuzzle(
      body.puzzleDate,
      authUser?.id ?? null,
      rawGuestHints,
    );
    res.setHeader("Cache-Control", "no-store");
    res.json(result);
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
    const authUser = res.locals.authUser as AuthUserDto | null | undefined;

    const result = await submitGuess(body, authUser?.id ?? null);
    res.setHeader("Cache-Control", "no-store");
    res.json(result);
  },
);

// ==================== Dashboard, Calendar (70-coin unlock), Badges & Leaderboard ====================

v1Router.get(
  "/user/dashboard",
  requireAuthMiddleware,
  validateRequest({ query: dailyPuzzleQuerySchema }),
  async (_req: Request, res: Response) => {
    const { query } = res.locals.validated as ValidatedLocals<{
      date?: string;
    }>;
    const authUser = res.locals.authUser as AuthUserDto;
    const dashboard = await getUserDashboard(authUser.id, query.date);
    res.setHeader("Cache-Control", "no-store");
    res.json(dashboard);
  },
);

v1Router.get(
  "/user/calendar",
  requireAuthMiddleware,
  validateRequest({ query: calendarQuerySchema }),
  async (_req: Request, res: Response) => {
    const { query } = res.locals.validated as ValidatedLocals<CalendarQueryInput>;
    const authUser = res.locals.authUser as AuthUserDto;
    const calendar = await getCalendarMonth(
      authUser.id,
      query.year,
      query.month,
    );
    res.setHeader("Cache-Control", "no-store");
    res.json(calendar);
  },
);

v1Router.post(
  "/calendar/unlock",
  requireAuthMiddleware,
  validateRequest({ body: unlockMissedDaySchema }),
  async (_req: Request, res: Response) => {
    const { body } = res.locals.validated as ValidatedLocals<
      unknown,
      unknown,
      UnlockMissedDayInput
    >;
    const authUser = res.locals.authUser as AuthUserDto;
    const unlocked = await unlockMissedDay(authUser.id, body.date);
    res.setHeader("Cache-Control", "no-store");
    res.json(unlocked);
  },
);

v1Router.get("/leaderboard", async (_req: Request, res: Response) => {
  const authUser = res.locals.authUser as AuthUserDto | null | undefined;
  const leaderboard = await getLeaderboard(authUser?.id ?? null);
  res.setHeader("Cache-Control", "no-store");
  res.json(leaderboard);
});
