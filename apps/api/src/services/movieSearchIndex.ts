import { db, resolveMoviePosterUrl } from "@repo/db";
import {
  matchesSearchTokens,
  normalizeSearchQuery,
  normalizeTitle,
  scoreSearchMatch,
  tokenizeQuery,
  type MovieSearchItem,
  type SearchQueryInput,
  type SearchResponse,
} from "@repo/shared";

/**
 * High-speed search index across 10,000+ movie records backed by PostgreSQL.
 * Builds a bigram inverted index over normalized titles for sub-5ms query latency.
 */
export class MovieSearchIndex {
  private items: MovieSearchItem[] = [];
  private bigramIndex = new Map<string, number[]>();
  private loadingPromise: Promise<void> | null = null;
  private loaded = false;

  get isLoaded(): boolean {
    return this.loaded;
  }

  get catalogCount(): number {
    return this.items.length;
  }

  loadFromItems(rawItems: readonly MovieSearchItem[]): void {
    const sorted = [...rawItems].sort((a, b) => {
      const popDiff = (b.popularity ?? 50) - (a.popularity ?? 50);
      if (popDiff !== 0) return popDiff;
      return a.title.localeCompare(b.title);
    });

    const nextIndex = new Map<string, number[]>();

    for (let idx = 0; idx < sorted.length; idx += 1) {
      const item = sorted[idx]!;
      const norm = item.normalizedTitle || normalizeTitle(item.title);
      item.normalizedTitle = norm;

      // Index unique 2-character grams for fast candidate narrowing
      const seenBigrams = new Set<string>();
      for (let i = 0; i < norm.length - 1; i += 1) {
        const bg = norm.slice(i, i + 2);
        if (!seenBigrams.has(bg)) {
          seenBigrams.add(bg);
          let bucket = nextIndex.get(bg);
          if (!bucket) {
            bucket = [];
            nextIndex.set(bg, bucket);
          }
          bucket.push(idx);
        }
      }
    }

    this.items = sorted;
    this.bigramIndex = nextIndex;
    this.loaded = true;
  }

  async ensureLoaded(forceReload = false): Promise<void> {
    if (this.loaded && !forceReload) return;
    if (this.loadingPromise && !forceReload) {
      await this.loadingPromise;
      return;
    }

    this.loadingPromise = (async () => {
      const rows = await db.movie.findMany({
        select: {
          id: true,
          title: true,
          normalizedTitle: true,
          industry: true,
          posterUrl: true,
          releaseYear: true,
          director: true,
          genres: true,
          contentRating: true,
          popularity: true,
        },
        orderBy: [{ popularity: "desc" }, { title: "asc" }],
      });

      this.loadFromItems(
        rows.map((row) => ({
          ...row,
          posterUrl: resolveMoviePosterUrl(row.id, row.posterUrl),
        })),
      );
    })();

    try {
      await this.loadingPromise;
    } finally {
      this.loadingPromise = null;
    }
  }

  reset(): void {
    this.items = [];
    this.bigramIndex.clear();
    this.loaded = false;
    this.loadingPromise = null;
  }

  search(input: SearchQueryInput): SearchResponse {
    const startNs = process.hrtime.bigint();
    const normalizedQuery = normalizeSearchQuery(input.q);
    const tokens = tokenizeQuery(normalizedQuery);

    if (tokens.length === 0) {
      const latencyMs = Number(
        (Number(process.hrtime.bigint() - startNs) / 1_000_000).toFixed(2),
      );
      return {
        query: input.q,
        normalizedQuery,
        count: 0,
        totalMatches: 0,
        latencyMs,
        results: [],
      };
    }

    const candidateIndices = this.getCandidateIndices(tokens);
    const scored: Array<{ item: MovieSearchItem; score: number }> = [];

    if (candidateIndices !== null) {
      for (const idx of candidateIndices) {
        const item = this.items[idx]!;
        if (!this.matchesFilters(item, input, tokens)) continue;
        scored.push({
          item,
          score: scoreSearchMatch(
            item.normalizedTitle,
            normalizedQuery,
            tokens,
            item.popularity,
          ),
        });
      }
    } else {
      for (const item of this.items) {
        if (!this.matchesFilters(item, input, tokens)) continue;
        scored.push({
          item,
          score: scoreSearchMatch(
            item.normalizedTitle,
            normalizedQuery,
            tokens,
            item.popularity,
          ),
        });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.title.localeCompare(b.item.title);
    });

    const results = scored.slice(0, input.limit).map((entry) => entry.item);
    const latencyMs = Number(
      (Number(process.hrtime.bigint() - startNs) / 1_000_000).toFixed(2),
    );

    return {
      query: input.q,
      normalizedQuery,
      count: results.length,
      totalMatches: scored.length,
      latencyMs,
      results,
    };
  }

  /**
   * Executes a direct PostgreSQL indexed search query using pg_trgm / B-tree indexes.
   */
  async searchPostgresDirect(
    query: string,
    limit = 10,
  ): Promise<{ results: MovieSearchItem[]; latencyMs: number }> {
    const startNs = process.hrtime.bigint();
    const normalized = normalizeSearchQuery(query);
    if (!normalized) {
      return { results: [], latencyMs: 0 };
    }

    const prefixPattern = `${normalized}%`;
    const containsPattern = `%${normalized}%`;

    const rows = await db.$queryRaw<
      Array<{
        id: string;
        title: string;
        normalizedTitle: string;
        industry: string;
        posterUrl: string | null;
        releaseYear: number;
        director: string;
        genres: string[];
        contentRating: string;
        popularity: number;
      }>
    >`
      SELECT id, title, "normalizedTitle", industry, "posterUrl", "releaseYear", director, genres, "contentRating", popularity
      FROM "Movie"
      WHERE "normalizedTitle" LIKE ${containsPattern}
      ORDER BY
        CASE
          WHEN "normalizedTitle" = ${normalized} THEN 0
          WHEN "normalizedTitle" LIKE ${prefixPattern} THEN 1
          ELSE 2
        END,
        popularity DESC,
        title ASC
      LIMIT ${limit}
    `;

    const latencyMs = Number(
      (Number(process.hrtime.bigint() - startNs) / 1_000_000).toFixed(2),
    );
    return {
      results: rows.map((row) => ({
        ...row,
        posterUrl: resolveMoviePosterUrl(row.id, row.posterUrl),
      })),
      latencyMs,
    };
  }

  private getCandidateIndices(tokens: readonly string[]): number[] | null {
    let smallestBucket: number[] | null = null;

    for (const token of tokens) {
      for (let i = 0; i < token.length - 1; i += 1) {
        const bg = token.slice(i, i + 2);
        const bucket = this.bigramIndex.get(bg);
        if (!bucket || bucket.length === 0) {
          return [];
        }
        if (smallestBucket === null || bucket.length < smallestBucket.length) {
          smallestBucket = bucket;
        }
      }
    }

    return smallestBucket;
  }

  private matchesFilters(
    item: MovieSearchItem,
    input: SearchQueryInput,
    tokens: readonly string[],
  ): boolean {
    if (input.yearFrom !== undefined && item.releaseYear < input.yearFrom) {
      return false;
    }
    if (input.yearTo !== undefined && item.releaseYear > input.yearTo) {
      return false;
    }
    return matchesSearchTokens(item.normalizedTitle, tokens);
  }
}

export const movieSearchIndex = new MovieSearchIndex();
