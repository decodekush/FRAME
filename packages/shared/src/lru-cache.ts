import type { MovieSearchItem } from "./types.js";
import {
  matchesSearchTokens,
  normalizeSearchQuery,
  scoreSearchMatch,
  tokenizeQuery,
} from "./normalize.js";

export interface LRUCacheOptions {
  capacity: number;
  ttlMs?: number;
  now?: () => number;
}

export interface LRUCacheStats {
  size: number;
  capacity: number;
  hits: number;
  misses: number;
  evictions: number;
  expirations: number;
  hitRate: number;
}

interface CacheEntry<V> {
  value: V;
  expiresAt: number | null;
}

/**
 * Generic O(1) Least Recently Used (LRU) cache backed by Map insertion order.
 */
export class LRUCache<K, V> {
  private readonly capacity: number;
  private readonly ttlMs: number | null;
  private readonly now: () => number;
  private readonly map = new Map<K, CacheEntry<V>>();

  private hits = 0;
  private misses = 0;
  private evictions = 0;
  private expirations = 0;

  constructor(options: LRUCacheOptions) {
    if (!Number.isInteger(options.capacity) || options.capacity < 1) {
      throw new RangeError("LRU cache capacity must be a positive integer");
    }
    this.capacity = options.capacity;
    this.ttlMs =
      options.ttlMs !== undefined && options.ttlMs > 0 ? options.ttlMs : null;
    this.now = options.now ?? (() => Date.now());
  }

  get size(): number {
    return this.map.size;
  }

  get(key: K): V | undefined {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }

    if (entry.expiresAt !== null && this.now() >= entry.expiresAt) {
      this.map.delete(key);
      this.expirations += 1;
      this.misses += 1;
      return undefined;
    }

    // Refresh recency in O(1)
    this.map.delete(key);
    this.map.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  peek(key: K): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && this.now() >= entry.expiresAt) {
      return undefined;
    }
    return entry.value;
  }

  set(key: K, value: V): void {
    const expiresAt = this.ttlMs !== null ? this.now() + this.ttlMs : null;

    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.capacity) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
        this.evictions += 1;
      }
    }

    this.map.set(key, { value, expiresAt });
  }

  has(key: K): boolean {
    const entry = this.map.get(key);
    if (!entry) return false;
    if (entry.expiresAt !== null && this.now() >= entry.expiresAt) {
      this.map.delete(key);
      this.expirations += 1;
      return false;
    }
    return true;
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
    this.expirations = 0;
  }

  keys(): K[] {
    return Array.from(this.map.keys());
  }

  getStats(): LRUCacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.map.size,
      capacity: this.capacity,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      expirations: this.expirations,
      hitRate: total === 0 ? 0 : Number((this.hits / total).toFixed(4)),
    };
  }
}

export interface CachedSearchRecord {
  normalizedQuery: string;
  results: MovieSearchItem[];
  totalMatches: number;
  exhaustive: boolean;
}

export interface SearchLookupResult {
  source: "exact-cache" | "prefix-cache";
  results: MovieSearchItem[];
  totalMatches: number;
}

export interface SearchTelemetrySnapshot {
  totalSearchIntents: number;
  debouncedSkips: number;
  networkRequests: number;
  exactCacheHits: number;
  prefixCacheHits: number;
  cacheSize: number;
  cacheCapacity: number;
  apiCallReductionPct: number;
  lastLatencyMs: number | null;
}

/**
 * Search-specific LRU wrapper supporting both exact query hits and zero-network
 * local narrowing when a shorter prefix query already captured all matches.
 */
export class MovieSearchCache {
  private readonly lru: LRUCache<string, CachedSearchRecord>;
  private totalSearchIntents = 0;
  private debouncedSkips = 0;
  private networkRequests = 0;
  private exactCacheHits = 0;
  private prefixCacheHits = 0;
  private lastLatencyMs: number | null = null;

  constructor(options?: Partial<LRUCacheOptions>) {
    this.lru = new LRUCache<string, CachedSearchRecord>({
      capacity: options?.capacity ?? 250,
      ttlMs: options?.ttlMs ?? 5 * 60 * 1000,
      now: options?.now,
    });
  }

  recordIntent(): void {
    this.totalSearchIntents += 1;
  }

  recordDebouncedSkip(): void {
    this.debouncedSkips += 1;
  }

  recordNetworkRequest(latencyMs: number): void {
    this.networkRequests += 1;
    this.lastLatencyMs = latencyMs;
  }

  resolve(rawQuery: string, limit = 10): SearchLookupResult | null {
    const normalized = normalizeSearchQuery(rawQuery);
    if (!normalized) return null;

    const exact = this.lru.get(normalized);
    if (exact && (exact.exhaustive || exact.results.length >= limit)) {
      this.exactCacheHits += 1;
      this.lastLatencyMs = 0.1;
      return {
        source: "exact-cache",
        results: exact.results.slice(0, limit),
        totalMatches: exact.totalMatches,
      };
    }

    // Check longest-to-shortest prefixes to see if an exhaustive prefix is cached.
    // Note: only contiguous prefixes without losing space boundaries can safely narrow.
    for (let end = normalized.length - 1; end >= 2; end -= 1) {
      const prefix = normalized.slice(0, end).trimEnd();
      if (prefix.length < 2) break;
      const prefixRecord = this.lru.peek(prefix);
      if (prefixRecord && prefixRecord.exhaustive) {
        const tokens = tokenizeQuery(normalized);
        const filtered = prefixRecord.results
          .filter((item) => matchesSearchTokens(item.normalizedTitle, tokens))
          .sort(
            (a, b) =>
              scoreSearchMatch(
                b.normalizedTitle,
                normalized,
                tokens,
                b.popularity,
              ) -
              scoreSearchMatch(
                a.normalizedTitle,
                normalized,
                tokens,
                a.popularity,
              ),
          );

        this.lru.set(normalized, {
          normalizedQuery: normalized,
          results: filtered,
          totalMatches: filtered.length,
          exhaustive: true,
        });
        this.prefixCacheHits += 1;
        this.lastLatencyMs = 0.2;

        return {
          source: "prefix-cache",
          results: filtered.slice(0, limit),
          totalMatches: filtered.length,
        };
      }
    }

    return null;
  }

  store(
    rawQuery: string,
    results: MovieSearchItem[],
    totalMatches: number,
  ): void {
    const normalized = normalizeSearchQuery(rawQuery);
    if (!normalized) return;

    this.lru.set(normalized, {
      normalizedQuery: normalized,
      results,
      totalMatches,
      exhaustive: results.length >= totalMatches,
    });
  }

  clear(): void {
    this.lru.clear();
    this.totalSearchIntents = 0;
    this.debouncedSkips = 0;
    this.networkRequests = 0;
    this.exactCacheHits = 0;
    this.prefixCacheHits = 0;
    this.lastLatencyMs = null;
  }

  getTelemetry(): SearchTelemetrySnapshot {
    const stats = this.lru.getStats();
    const avoided =
      this.debouncedSkips + this.exactCacheHits + this.prefixCacheHits;
    const denominator = Math.max(
      this.totalSearchIntents,
      avoided + this.networkRequests,
    );
    const reduction =
      denominator === 0
        ? 0
        : Number(((avoided / denominator) * 100).toFixed(1));

    return {
      totalSearchIntents: denominator,
      debouncedSkips: this.debouncedSkips,
      networkRequests: this.networkRequests,
      exactCacheHits: this.exactCacheHits,
      prefixCacheHits: this.prefixCacheHits,
      cacheSize: stats.size,
      cacheCapacity: stats.capacity,
      apiCallReductionPct: reduction,
      lastLatencyMs: this.lastLatencyMs,
    };
  }
}
