import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateGuess,
  type AuthUserDto,
  type DailyPuzzleSummary,
  type GuessResponse,
  type LeaderboardResponse,
  type MovieDto,
  type PuzzleHintResponse,
  type SearchResponse,
  type UserDashboardResponse,
} from "@repo/shared";
import { FramesGame } from "../components/FramesGame";

const targetMovie: MovieDto = {
  id: "mov_interstellar",
  title: "Interstellar",
  normalizedTitle: "interstellar",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_interstellar/poster",
  genres: ["Sci-Fi", "Drama", "Adventure"],
  releaseYear: 2014,
  boxOffice: 731_000_000,
  contentRating: "PG-13",
  criticsScore: 8.7,
  studio: "Paramount Pictures",
  topCast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain"],
  director: "Christopher Nolan",
  popularity: 995,
};

const wrongMovie: MovieDto = {
  id: "mov_inception",
  title: "Inception",
  normalizedTitle: "inception",
  industry: "Hollywood",
  posterUrl: "/api/v1/movies/mov_inception/poster",
  genres: ["Sci-Fi", "Action", "Thriller"],
  releaseYear: 2010,
  boxOffice: 839_000_000,
  contentRating: "PG-13",
  criticsScore: 8.8,
  studio: "Warner Bros. Pictures",
  topCast: ["Leonardo DiCaprio", "Joseph Gordon-Levitt", "Elliot Page"],
  director: "Christopher Nolan",
  popularity: 998,
};

const bollywoodMovie: MovieDto = {
  id: "mov_dangal",
  title: "Dangal",
  normalizedTitle: "dangal",
  industry: "Bollywood",
  posterUrl: "/api/v1/movies/mov_dangal/poster",
  genres: ["Drama", "Biography", "Sports"],
  releaseYear: 2016,
  boxOffice: 307_000_000,
  contentRating: "PG",
  criticsScore: 8.3,
  studio: "Aamir Khan Productions",
  topCast: ["Aamir Khan", "Fatima Sana Shaikh", "Sanya Malhotra"],
  director: "Nitesh Tiwari",
  popularity: 992,
};

const initialPuzzle: DailyPuzzleSummary = {
  puzzleNumber: 104,
  date: "2026-12-18",
  maxGuesses: 10,
  attributeCount: 8,
  totalCatalogCount: 19089,
  stats: { plays: 12, wins: 9, winRate: 75, avgGuesses: 4.2 },
};

const mockUser: AuthUserDto = {
  id: "user_demo",
  email: "player.google@frames.local",
  name: "Google Cinephile",
  username: "google_cinephile",
  avatarUrl: "",
  providers: ["google"],
  coins: 110,
  currentStreak: 4,
  maxStreak: 12,
  totalScore: 3420,
  totalWins: 4,
  totalPlayed: 4,
  lastSolvedDate: "2026-12-17",
};

function makeDashboard(
  userCoins: number,
  unlockedMissedDate: string | null,
): UserDashboardResponse {
  return {
    user: { ...mockUser, coins: userCoins },
    todayDate: "2026-12-18",
    activeAttempt: {
      date: unlockedMissedDate ?? "2026-12-18",
      status: "unstarted",
      guessesUsed: 0,
      hintsUsed: 0,
      isMissedDayUnlock: unlockedMissedDate !== null,
      evaluations: [],
      revealedHints: [],
      scoreEarned: 0,
      coinsEarned: 0,
    },
    badges: [
      {
        badgeCode: "STREAK_30",
        label: "30-Day Streak",
        category: "milestone",
        description: "Solve 30 daily Frames puzzles.",
        earnedAt: null,
        unlocked: false,
        progress: 4,
        target: 30,
      },
      {
        badgeCode: "MONTH_2026_12",
        label: "December 2026 Perfection",
        category: "monthly",
        description: "Complete every eligible puzzle in December 2026.",
        earnedAt: null,
        unlocked: false,
        progress: 14,
        target: 18,
      },
    ],
    calendar: {
      year: 2026,
      month: 12,
      daysInMonth: 31,
      solvedCount: 14,
      eligibleCount: 18,
      monthBadgeEarned: false,
      days: [
        {
          date: "2026-12-16",
          puzzleNumber: 102,
          status: unlockedMissedDate === "2026-12-16" ? "unlocked" : "missed",
          canUnlockWithCoins: unlockedMissedDate !== "2026-12-16",
          unlockCost: 70,
        },
        {
          date: "2026-12-17",
          puzzleNumber: 103,
          status: "solved",
          guessesUsed: 3,
          hintsUsed: 0,
          scoreEarned: 920,
          canUnlockWithCoins: false,
          unlockCost: 70,
        },
        {
          date: "2026-12-18",
          puzzleNumber: 104,
          status: "today_unsolved",
          guessesUsed: 0,
          hintsUsed: 0,
          canUnlockWithCoins: false,
          unlockCost: 70,
        },
      ],
    },
    rank: 2,
  };
}

const mockLeaderboard: LeaderboardResponse = {
  entries: [
    {
      rank: 1,
      userId: "user_top",
      name: "Satyajit Fan",
      username: "ray_master",
      avatarUrl: "",
      totalScore: 5200,
      totalWins: 5,
      currentStreak: 5,
      maxStreak: 5,
      avgHintsUsed: 0.0,
      avgGuesses: 2.6,
      badgeCount: 2,
      topBadgeLabel: "100-Day Streak",
    },
    {
      rank: 2,
      userId: "user_demo",
      name: "Google Cinephile",
      username: "google_cinephile",
      avatarUrl: "",
      totalScore: 3420,
      totalWins: 4,
      currentStreak: 4,
      maxStreak: 12,
      avgHintsUsed: 0.25,
      avgGuesses: 3.5,
      badgeCount: 0,
      topBadgeLabel: null,
    },
  ],
  currentUserRank: 2,
  totalPlayers: 2,
  scoringFormulaSummary:
    "1000 base - 75/extra guess - 160/hint + streak bonus; ties favor lowest avg hints.",
};

describe("FramesGame UI integration, gamification & accessibility", () => {
  const writeTextMock = vi.fn(async (_text: string) => undefined);
  let signedIn = false;
  let userCoins = 110;
  let unlockedMissedDate: string | null = null;
  let unlockedDatesCount = 0;

  beforeEach(() => {
    window.localStorage.clear();
    signedIn = false;
    userCoins = 110;
    unlockedMissedDate = null;
    unlockedDatesCount = 0;

    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.includes("/api/v1/auth/me")) {
          return new Response(
            JSON.stringify({
              user: signedIn ? { ...mockUser, coins: userCoins } : null,
              oauthProviders: {
                googleConfigured: false,
                githubConfigured: false,
                devFallbackEnabled: true,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes("/api/v1/auth/dev-login") && init?.method === "POST") {
          signedIn = true;
          return new Response(
            JSON.stringify({ user: { ...mockUser, coins: userCoins } }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes("/api/v1/user/dashboard")) {
          return new Response(
            JSON.stringify(makeDashboard(userCoins, unlockedMissedDate)),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes("/api/v1/calendar/unlock") && init?.method === "POST") {
          const payload = JSON.parse(String(init.body)) as { date: string };
          userCoins -= 70;
          unlockedMissedDate = payload.date;
          unlockedDatesCount += 1;
          return new Response(
            JSON.stringify({
              date: payload.date,
              puzzleNumber: 102,
              remainingCoins: userCoins,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes("/api/v1/leaderboard")) {
          return new Response(JSON.stringify(mockLeaderboard), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (url.includes("/api/v1/puzzle/daily")) {
          const isUnlocked = url.includes("2026-12-16");
          return new Response(
            JSON.stringify({
              ...initialPuzzle,
              date: isUnlocked ? "2026-12-16" : "2026-12-18",
              puzzleNumber: isUnlocked ? 102 : 104,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url.includes("/api/v1/puzzle/hint") && init?.method === "POST") {
          const body: PuzzleHintResponse = {
            date: "2026-12-18",
            hintsUsed: 1,
            maxHints: 3,
            hints: [
              {
                level: 1,
                label: "Era & Industry",
                text: "2010s Hollywood release · Rated PG-13",
              },
            ],
          };
          return new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (url.includes("/api/v1/movies/search")) {
          const queryParam = new URL("http://localhost" + url).searchParams.get("q") ?? "";
          if (queryParam.toLowerCase().includes("dang")) {
            const searchBody: SearchResponse = {
              query: queryParam,
              normalizedQuery: queryParam.toLowerCase(),
              count: 1,
              totalMatches: 1,
              latencyMs: 1.5,
              results: [
                {
                  id: bollywoodMovie.id,
                  title: bollywoodMovie.title,
                  normalizedTitle: bollywoodMovie.normalizedTitle,
                  industry: bollywoodMovie.industry,
                  posterUrl: bollywoodMovie.posterUrl,
                  releaseYear: bollywoodMovie.releaseYear,
                  director: bollywoodMovie.director,
                  genres: bollywoodMovie.genres,
                  contentRating: bollywoodMovie.contentRating,
                  popularity: bollywoodMovie.popularity,
                },
              ],
            };
            return new Response(JSON.stringify(searchBody), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }

          const searchBody: SearchResponse = {
            query: "in",
            normalizedQuery: "in",
            count: 2,
            totalMatches: 2,
            latencyMs: 2.1,
            results: [
              {
                id: wrongMovie.id,
                title: wrongMovie.title,
                normalizedTitle: wrongMovie.normalizedTitle,
                industry: wrongMovie.industry,
                posterUrl: wrongMovie.posterUrl,
                releaseYear: wrongMovie.releaseYear,
                director: wrongMovie.director,
                genres: wrongMovie.genres,
                contentRating: wrongMovie.contentRating,
                popularity: wrongMovie.popularity,
              },
              {
                id: targetMovie.id,
                title: targetMovie.title,
                normalizedTitle: targetMovie.normalizedTitle,
                industry: targetMovie.industry,
                posterUrl: targetMovie.posterUrl,
                releaseYear: targetMovie.releaseYear,
                director: targetMovie.director,
                genres: targetMovie.genres,
                contentRating: targetMovie.contentRating,
                popularity: targetMovie.popularity,
              },
            ],
          };
          return new Response(JSON.stringify(searchBody), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (url.includes("/api/v1/guesses") && init?.method === "POST") {
          const payload = JSON.parse(String(init.body)) as {
            movieId: string;
            guessNumber: number;
          };
          const chosen =
            payload.movieId === targetMovie.id ? targetMovie : wrongMovie;
          const evaluation = evaluateGuess(chosen, targetMovie);
          const won = chosen.id === targetMovie.id;
          const body: GuessResponse = {
            puzzleNumber: 104,
            date: "2026-12-18",
            guessNumber: payload.guessNumber,
            maxGuesses: 10,
            won,
            isGameOver: won,
            evaluation,
            answer: won ? targetMovie : undefined,
            coinsEarned: won ? 10 : 0,
            scoreEarned: won ? 945 : 0,
          };
          return new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        return new Response(JSON.stringify({ error: { message: "Not found" } }), {
          status: 404,
        });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("plays a complete game with Bollywood search, progressive hints, victory rewards, share grid, and axe-core a11y audit", async () => {
    const { container } = render(
      <FramesGame initialPuzzle={initialPuzzle} todayDate="2026-12-18" />,
    );

    expect(
      screen.getByRole("heading", { name: /daily movie mystery/i }),
    ).toBeInTheDocument();

    const initialAxe = await axe.run(container);
    expect(initialAxe.violations).toEqual([]);

    // 1. Verify Bollywood film appears in search dropdown with Bollywood pill
    const combobox = screen.getByRole("combobox");
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "dang" } });
    await screen.findByRole("option", { name: /dangal/i });
    expect(screen.getByText("Bollywood")).toBeInTheDocument();

    // 2. Request a progressive hint
    fireEvent.click(screen.getByRole("button", { name: /reveal hint/i }));
    expect(
      await screen.findByText(/2010s Hollywood release/i),
    ).toBeInTheDocument();

    // 3. Search and submit a wrong guess ("Inception")
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "in" } });
    const inceptionOption = await screen.findByRole("option", {
      name: /inception/i,
    });
    fireEvent.mouseDown(inceptionOption);

    await waitFor(() => {
      expect(screen.getByTestId("guess-counter")).toHaveTextContent("1/10");
    });
    expect(
      screen.getByRole("region", { name: /deduced clues summary/i }),
    ).toBeInTheDocument();

    // 4. Refine via LRU prefix cache and submit winning guess ("Interstellar")
    fireEvent.focus(combobox);
    fireEvent.change(combobox, { target: { value: "inter" } });
    expect(screen.getByTestId("search-source-badge")).toHaveTextContent(
      /prefix cache hit/i,
    );

    const interstellarOption = await screen.findByRole("option", {
      name: /interstellar/i,
    });
    fireEvent.mouseDown(interstellarOption);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /curtain call/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/\+10 coins · \+945 pts/i)).toBeInTheDocument();

    // Share button copies spoiler-free emoji grid
    const shareButton = screen.getByRole("button", { name: /share result/i });
    fireEvent.click(shareButton);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(writeTextMock.mock.calls[0]?.[0]).toContain("Frames #104 — 2/10");
    expect(writeTextMock.mock.calls[0]?.[0]).not.toContain("Interstellar");

    // Persistence check
    const rawSaved = window.localStorage.getItem("frames:game:v1:2026-12-18");
    expect(rawSaved).toBeTruthy();
    expect(JSON.parse(rawSaved!).won).toBe(true);

    // Open Rules modal and verify accessible dialog + Escape close
    fireEvent.click(screen.getByRole("button", { name: /rules/i }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    const finalAxe = await axe.run(container);
    expect(finalAxe.violations).toEqual([]);
  });

  it("supports fallback Google login, Calendar 70-coin missed-day unlock, Badges, and Leaderboard", async () => {
    const { container } = render(
      <FramesGame initialPuzzle={initialPuzzle} todayDate="2026-12-18" />,
    );

    // Sign in via fallback AuthModal
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    const googleFallbackBtn = await screen.findByRole("button", {
      name: /continue with google \(local fallback\)/i,
    });
    fireEvent.click(googleFallbackBtn);

    // Navigate to Dashboard & verify streak, coins, calendar, and badges
    await screen.findByRole("button", { name: /google cinephile/i });
    fireEvent.click(screen.getByRole("button", { name: /^dashboard$/i }));

    expect(
      await screen.findByText(/daily puzzle calendar/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/30-day streak/i)).toBeInTheDocument();

    const dashboardAxe = await axe.run(container);
    expect(dashboardAxe.violations).toEqual([]);

    // Unlock missed day 2026-12-16 for 70 coins
    const missedDayBtn = screen.getByRole("button", {
      name: /16 december — missed/i,
    });
    fireEvent.click(missedDayBtn);

    const spendCoinsBtn = await screen.findByRole("button", {
      name: /spend 70 coins & play/i,
    });
    fireEvent.click(spendCoinsBtn);

    await waitFor(() => {
      expect(unlockedDatesCount).toBe(1);
      expect(screen.getByText(/unlocked missed day/i)).toBeInTheDocument();
    });

    // Navigate to Global Leaderboard and inspect hint tie-breaker + a11y
    fireEvent.click(screen.getByRole("button", { name: /^leaderboard$/i }));
    expect(
      await screen.findByRole("heading", {
        name: /global cinephile leaderboard/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Satyajit Fan")).toBeInTheDocument();

    const leaderboardAxe = await axe.run(container);
    expect(leaderboardAxe.violations).toEqual([]);
  });
});
