import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateGuess,
  type DailyPuzzleSummary,
  type GuessResponse,
  type MovieDto,
  type SearchResponse,
} from "@repo/shared";
import { FramesGame } from "../components/FramesGame";

const targetMovie: MovieDto = {
  id: "mov_interstellar",
  title: "Interstellar",
  normalizedTitle: "interstellar",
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

const initialPuzzle: DailyPuzzleSummary = {
  puzzleNumber: 104,
  date: "2026-12-18",
  maxGuesses: 10,
  attributeCount: 8,
  totalCatalogCount: 10500,
  stats: { plays: 12, wins: 9, winRate: 75, avgGuesses: 4.2 },
};

describe("FramesGame UI integration & accessibility", () => {
  const writeTextMock = vi.fn(async (_text: string) => undefined);

  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);

        if (url.includes("/api/v1/puzzle/daily")) {
          return new Response(JSON.stringify(initialPuzzle), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (url.includes("/api/v1/movies/search")) {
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

  it("plays a complete game from search to victory, persists stats, copies share grid, and passes axe-core a11y audit", async () => {
    const { container } = render(
      <FramesGame initialPuzzle={initialPuzzle} todayDate="2026-12-18" />,
    );

    expect(
      screen.getByRole("heading", { name: /daily movie mystery/i }),
    ).toBeInTheDocument();

    // Run axe-core WCAG accessibility check on initial render
    const initialAxe = await axe.run(container);
    expect(initialAxe.violations).toEqual([]);

    // 1. Search and submit a wrong guess ("Inception")
    const combobox = screen.getByRole("combobox");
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

    // 2. Search again (hits LRU cache!) and submit the winning guess ("Interstellar")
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
    fireEvent.click(screen.getByRole("button", { name: /^rules$/i }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Final axe-core accessibility audit on completed board
    const finalAxe = await axe.run(container);
    expect(finalAxe.violations).toEqual([]);
  });
});
