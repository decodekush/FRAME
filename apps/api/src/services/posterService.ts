import type { Movie } from "@repo/db";

interface Palette {
  bg1: string;
  bg2: string;
  accent: string;
}

const GENRE_PALETTES: Record<string, Palette> = {
  "Sci-Fi": { bg1: "#0f172a", bg2: "#1e3a8a", accent: "#38bdf8" },
  Action: { bg1: "#1c1917", bg2: "#7f1d1d", accent: "#f97316" },
  Animation: { bg1: "#1e1b4b", bg2: "#0f766e", accent: "#fbbf24" },
  Horror: { bg1: "#09090b", bg2: "#450a0a", accent: "#f43f5e" },
  Romance: { bg1: "#2e1065", bg2: "#831843", accent: "#f472b6" },
  Comedy: { bg1: "#1f2937", bg2: "#b45309", accent: "#fde047" },
  Crime: { bg1: "#0f172a", bg2: "#334155", accent: "#f59e0b" },
  Drama: { bg1: "#111827", bg2: "#312e81", accent: "#c084fc" },
  Thriller: { bg1: "#090d16", bg2: "#1e293b", accent: "#22d3ee" },
  Biography: { bg1: "#1c1917", bg2: "#3f6212", accent: "#a3e635" },
  Fantasy: { bg1: "#1e1b4b", bg2: "#4c1d95", accent: "#e879f9" },
};

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wrapTitleLines(title: string): string[] {
  const words = title.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > 13 && current) {
      lines.push(current);
      current = word;
      if (lines.length === 3) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < 3) {
    lines.push(current);
  }
  return lines.map((line) =>
    line.length > 15 ? `${line.slice(0, 14)}…` : line,
  );
}

/**
 * Generates an immutable, genre-styled cinema SVG poster thumbnail for a Movie record.
 */
export function renderMoviePosterSvg(
  movie: Pick<
    Movie,
    "id" | "title" | "industry" | "genres" | "releaseYear" | "criticsScore" | "contentRating"
  >,
): string {
  const primaryGenre = movie.genres[0] ?? "Drama";
  const palette = GENRE_PALETTES[primaryGenre] ?? {
    bg1: "#0f172a",
    bg2: "#1e293b",
    accent: "#f59e0b",
  };
  const titleLines = wrapTitleLines(movie.title);
  const industryTag =
    movie.industry === "Bollywood"
      ? "BOLLYWOOD"
      : movie.industry === "World Cinema"
        ? "WORLD"
        : "HOLLYWOOD";

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${110 + idx * 20}" text-anchor="middle" fill="#f8fafc" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 240" width="160" height="240" role="img" aria-label="${escapeXml(movie.title)} poster">
  <defs>
    <linearGradient id="g-${escapeXml(movie.id)}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bg1}"/>
      <stop offset="100%" stop-color="${palette.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="160" height="240" rx="12" fill="url(#g-${escapeXml(movie.id)})"/>
  <rect x="6" y="6" width="148" height="228" rx="9" fill="none" stroke="${palette.accent}" stroke-opacity="0.45" stroke-width="1.5"/>
  <circle cx="80" cy="58" r="24" fill="${palette.accent}" fill-opacity="0.16" stroke="${palette.accent}" stroke-opacity="0.6" stroke-width="1.5"/>
  <text x="80" y="63" text-anchor="middle" fill="${palette.accent}" font-family="ui-monospace, monospace" font-size="14" font-weight="700">${escapeXml(String(movie.releaseYear))}</text>
  <rect x="20" y="16" width="120" height="16" rx="4" fill="#090d16" fill-opacity="0.55"/>
  <text x="80" y="27" text-anchor="middle" fill="${palette.accent}" font-family="ui-monospace, monospace" font-size="8.5" font-weight="700" letter-spacing="1.2">${escapeXml(industryTag)}</text>
  ${titleSvg}
  <rect x="20" y="196" width="120" height="24" rx="6" fill="#090d16" fill-opacity="0.7"/>
  <text x="34" y="212" fill="#fbbf24" font-family="ui-monospace, monospace" font-size="10.5" font-weight="700">★ ${escapeXml(movie.criticsScore.toFixed(1))}</text>
  <text x="128" y="212" text-anchor="end" fill="#cbd5e1" font-family="ui-monospace, monospace" font-size="10" font-weight="600">${escapeXml(movie.contentRating)}</text>
</svg>`;
}
