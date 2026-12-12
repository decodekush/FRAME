import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MovieSearchItem } from "@repo/shared";
import { MovieSearchCombobox } from "../components/MovieSearchCombobox";

const sampleResults: MovieSearchItem[] = [
  {
    id: "mov_1",
    title: "Inception",
    normalizedTitle: "inception",
    industry: "Hollywood",
    posterUrl: "/api/v1/movies/mov_1/poster",
    releaseYear: 2010,
    director: "Christopher Nolan",
    genres: ["Sci-Fi", "Action"],
    contentRating: "PG-13",
    popularity: 998,
  },
  {
    id: "mov_2",
    title: "Dangal",
    normalizedTitle: "dangal",
    industry: "Bollywood",
    posterUrl: "/api/v1/movies/mov_2/poster",
    releaseYear: 2016,
    director: "Nitesh Tiwari",
    genres: ["Drama", "Sports"],
    contentRating: "PG",
    popularity: 992,
  },
];

describe("MovieSearchCombobox ARIA & Keyboard Navigation", () => {
  it("exposes compliant WAI-ARIA combobox/listbox attributes and supports arrow + enter selection", () => {
    const onSelectMovie = vi.fn();
    const onQueryChange = vi.fn();

    render(
      <MovieSearchCombobox
        query="in"
        onQueryChange={onQueryChange}
        onClear={vi.fn()}
        results={sampleResults}
        totalMatches={2}
        isLoading={false}
        isSubmitting={false}
        disabled={false}
        error={null}
        lastSource="exact-cache"
        lastLatencyMs={0.1}
        guessedMovieIds={new Set()}
        onSelectMovie={onSelectMovie}
      />,
    );

    const input = screen.getByRole("combobox", {
      name: /search a movie title/i,
    });
    fireEvent.focus(input);

    expect(input).toHaveAttribute("aria-autocomplete", "list");
    expect(input).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", { name: /matching movies/i });
    expect(input.getAttribute("aria-controls")).toBe(listbox.id);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input.getAttribute("aria-activedescendant")).toBe(options[0]?.id);

    // Move down to Bollywood film Dangal and press Enter
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(input.getAttribute("aria-activedescendant")).toBe(options[1]?.id);
    expect(screen.getByText("Bollywood")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectMovie).toHaveBeenCalledWith(sampleResults[1]);
  });

  it("prevents re-submitting already guessed movies and closes on Escape", () => {
    const onSelectMovie = vi.fn();

    render(
      <MovieSearchCombobox
        query="in"
        onQueryChange={vi.fn()}
        onClear={vi.fn()}
        results={sampleResults}
        totalMatches={2}
        isLoading={false}
        isSubmitting={false}
        disabled={false}
        error={null}
        lastSource="network"
        lastLatencyMs={4.2}
        guessedMovieIds={new Set(["mov_1"])}
        onSelectMovie={onSelectMovie}
      />,
    );

    const input = screen.getByRole("combobox");
    fireEvent.focus(input);

    const options = screen.getAllByRole("option");
    expect(options[0]).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Guessed")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectMovie).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveAttribute("aria-expanded", "false");
  });
});
