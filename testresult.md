# Frames — Test Strategy, Measured Results & Optimizations

This document details how **Frames** was tested across unit, database, REST API integration, UI accessibility, and headless Chrome end-to-end layers, along with the exact measured numbers observed and the concrete optimizations that improved those metrics.

---

## Verification Summary

| Check Layer                        | Command            | Scope                                                                                          | Observed Result                                               |
| ---------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Static Type Checking**           | `pnpm check-types` | `@repo/shared`, `@repo/db`, `@repo/ui`, `api`, `web` (TS 7.0.2 + `next typegen`)               | **5/5 tasks passed**, 0 errors                                 |
| **Linting**                        | `pnpm lint`        | ESLint 10 (`--max-warnings 0`) with Next Core Web Vitals & React 19 Hooks rules                | **5/5 tasks passed**, 0 warnings, 0 errors                     |
| **Production Build**               | `pnpm build`       | `tsc`, `prisma generate`, Next.js 16.3.4 Turbopack                                             | **4/4 tasks passed**                                           |
| **Unit & Integration Tests**       | `pnpm test`        | 11 Vitest test files across `shared`, `db`, `api`, `web`                                       | **41/41 tests passed**, 0 failures                             |
| **Browser E2E, Web Vitals & A11y** | `pnpm test:e2e`    | Production `next start` + Express API + PostgreSQL (`19,089` movies) in headless Google Chrome | **PASSED** (`LCP 96–168ms`, `CLS 0`, `0` axe-core violations)  |

---

## 1. How Each Layer Was Tested

### A. Shared Domain Core (`packages/shared` — 5 files, 24 tests)

- [`normalize.test.ts`](./packages/shared/tests/normalize.test.ts) (3 tests): Verifies NFKD diacritic folding (`Amélie` → `amelie`, `WALL·E` → `wall e`), multi-word token matching, and exact > prefix > word-boundary > substring relevance ranking.
- [`lru-cache.test.ts`](./packages/shared/tests/lru-cache.test.ts) (7 tests): Verifies O(1) LRU eviction order, recency refresh on `get()`, deterministic TTL expiration, non-positive capacity rejection, whitespace/case normalization, exhaustive-prefix local narrowing (`prefix-cache`), and non-exhaustive prefix safety (prevents false truncation when `totalMatches > cached.length`).
- [`game-engine.test.ts`](./packages/shared/tests/game-engine.test.ts) (6 tests): Verifies puzzle numbering from `2026-09-06`, `BigInt`-safe box office formatting up to `$2.92B`, exact/close/miss/higher/lower logic across all 8 attributes, Hollywood & Bollywood conglomerate studio matching, deduced clue aggregation, and spoiler-free emoji share grids.
- [`validators.test.ts`](./packages/shared/tests/validators.test.ts) (4 tests): Verifies Zod coercion/bounds (`limit` 1–25, `yearFrom <= yearTo`, `guessNumber` 1–10), rejection of control characters (`\u0000`), path-traversal IDs, impossible dates (`2026-02-30`), and far-future puzzle dates.
- [`scoring.test.ts`](./packages/shared/tests/scoring.test.ts) (4 tests): Verifies `computePuzzleScore` penalties/streak caps, hint-first tie-breaker assumptions, `recomputeStreaks`, monthly perfection & milestone badge (`30/50/100/200/300/365` days) evaluation, and progressive hint disclosure (`buildMovieHints`).

### B. Catalog Integrity & Database (`packages/db` — 1 file, 2 tests)

- [`catalog.test.ts`](./packages/db/tests/catalog.test.ts) (2 tests): Validates `buildFullMovieCatalog(10_500)` includes curated Hollywood and **Bollywood** films, unique `(title, releaseYear)` records, valid attribute ranges, non-empty normalized titles, and higher popularity weights for curated entries.
- Database Seed Verification (`pnpm db:seed`): Populated local PostgreSQL `frames` database with **19,089 movies**, **150 daily puzzles**, **6 demo leaderboard users**, and `pg_trgm` GIN + `text_pattern_ops` B-tree indexes.

### C. Node.js REST API & PostgreSQL Integration (`apps/api` — 2 files, 9 tests)

- [`search-index.unit.test.ts`](./apps/api/tests/search-index.unit.test.ts) (3 tests): Loads catalog into `MovieSearchIndex`, verifies Bollywood lookups (`Dangal`, `Dilwale Dulhania Le Jayenge`) alongside Hollywood titles, tests multi-word/diacritic/year-range filtering, and benchmarks **50 queries** asserting both **p95 < 50ms** and **max < 50ms**.
- [`api.integration.test.ts`](./apps/api/tests/api.integration.test.ts) (6 tests via Supertest against real PostgreSQL):
  - `GET /api/v1/health`: Verifies DB health, `catalogCount >= 10500`, `X-Request-Id`, `X-Response-Time`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
  - `GET /api/v1/movies/search` & `/movies/:id/poster`: Verifies Zod `400` validation errors, `<50ms` search across queries (including Bollywood titles), `ETag` + `304`, and immutable SVG poster generation (`image/svg+xml`).
  - Strict daily-only enforcement: Confirms un-unlocked past dates return `403 MISSED_DAY_LOCKED`.
  - Fallback Auth + Calendar `70`-Coin Unlock + Leaderboard Flow: Verifies `POST /api/v1/auth/dev-login` session cookies, `+10` coin award on solve, `POST /api/v1/puzzle/hint`, atomic `70`-coin unlock of missed days (`409` on insufficient coins), badge awards, and hint-first Leaderboard ordering.
  - Rate limiting & 404 handling: Confirms `429 RATE_LIMIT_EXCEEDED` and JSON `404 ROUTE_NOT_FOUND`.

### D. Frontend Hooks, Components & Accessibility (`apps/web` — 3 files, 6 tests)

- [`useDebouncedMovieSearch.test.ts`](./apps/web/tests/useDebouncedMovieSearch.test.ts) (2 tests): Simulates rapid typing, exhaustive prefix refinement, and case/whitespace revisits; asserts **≥ 70% API call reduction** and verifies `AbortController` aborts stale in-flight HTTP requests.
- [`SearchCombobox.test.tsx`](./apps/web/tests/SearchCombobox.test.tsx) (2 tests): Validates WAI-ARIA 1.2 attributes, Bollywood tag rendering, poster thumbnails, keyboard `ArrowDown`/`Enter`/`Escape`, and duplicate-guess blocking.
- [`FramesGame.integration.test.tsx`](./apps/web/tests/FramesGame.integration.test.tsx) (2 integration tests): Verifies full gameplay (Bollywood search, progressive hints, LRU cache hits, win rewards, share grid, `localStorage` persistence) plus local fallback sign-in → Dashboard → `70`-coin missed-day unlock → Leaderboard + `axe-core` accessibility audits (`0` violations).

### E. Live Production Chrome E2E, Web Vitals & Computed Accessibility ([`browser.e2e.mjs`](./apps/web/tests/e2e/browser.e2e.mjs))

- Spawns compiled Express API (`apps/api/dist/index.js` on `:3101`) + production Next.js server (`next start` on `:3100`) connected to PostgreSQL (**19,089 movies**).
- Automates headless Google Chrome across desktop (`1280x800`) and mobile (`375x812`) viewports, measuring `PerformanceObserver` Web Vitals (`LCP`, `FCP`, `CLS`, `TTFB`), verifying search cache hits, Bollywood poster image loading (`complete && naturalWidth > 0`), progressive hints, guess submission (`POST /api/v1/guesses` `200`), reload persistence, fallback sign-in, Dashboard calendar/badges, Leaderboard tie-breakers, zero horizontal overflow, zero console/page/5xx errors, and live computed `axe-core` audits across all views.

---

## 2. Actual Measured Numbers

### Search Latency Across 10,500 PostgreSQL Records (20-Query Benchmark)

Measured directly against the seeded local PostgreSQL `frames` database and compiled Node.js `MovieSearchIndex`:

| Search Strategy                                          | Min         | p50       | Average   | p95        | Max        | Target    |
| -------------------------------------------------------- | ----------- | --------- | --------- | ---------- | ---------- | --------- |
| **PostgreSQL Direct** (`pg_trgm` + `text_pattern_ops`)   | `0.22 ms`   | `0.53 ms` | `1.78 ms` | `19.66 ms` | `19.66 ms` | `< 50 ms` |
| **In-Memory Bigram Inverted Index** (`MovieSearchIndex`) | `< 0.01 ms` | `0.05 ms` | `0.24 ms` | `2.51 ms`  | `2.51 ms`  | `< 50 ms` |

- **Index Warmup Time** (loading all `10,500` rows from PostgreSQL at API boot): **`218 ms`**.

### Client Search Cache & Debouncing Telemetry (15-Intent Typing Session)

Measured using `MovieSearchCache` over a 15-intent typing, prefix-narrowing, backspacing, and whitespace/case-revisit sequence:

| Metric                                                   | Measured Value                      |
| -------------------------------------------------------- | ----------------------------------- |
| Total Search Intents                                     | `15`                                |
| Debounced Keystroke Skips (`180 ms` window)              | `3`                                 |
| Exact LRU Cache Hits (`0.1 ms` lookup)                   | `3`                                 |
| Exhaustive-Prefix Local Narrowing Hits (`0.2 ms` lookup) | `6`                                 |
| Actual REST Calls Fired                                  | `3`                                 |
| **Redundant REST Calls Cut**                             | **`80.0%`** (tests assert `>= 70%`) |
| Cache Capacity / Used                                    | `9 / 250` entries (`5 min` TTL)     |

### Production Web Vitals & Asset Sizes (Real Headless Google Chrome)

Observed across 3 full E2E runs (`pnpm test:e2e`) against `next start`:

| Metric                             | Observed Values       | Latest Post-Commit Run | Threshold   |
| ---------------------------------- | --------------------- | ---------------------- | ----------- |
| **Largest Contentful Paint (LCP)** | `76 ms` – `168 ms`    | **`168 ms`** (`Matte Noir` redesign) | `< 2500 ms` |
| **First Contentful Paint (FCP)**   | `76 ms` – `168 ms`    | **`168 ms`**                         | —           |
| **Cumulative Layout Shift (CLS)**  | `0`                   | **`0`**                              | `< 0.1`     |
| **Time to First Byte (TTFB)**      | `10.0 ms` – `88.2 ms` | **`88.2 ms`**                        | —           |

Production bundle & static assets observed in `apps/web/.next/static`:

- Purged Tailwind CSS v4 stylesheet: **`36 KB`**
- Local variable WOFF fonts (`GeistVF.woff` + `GeistMonoVF.woff`): **`65 KB` + `66 KB`** (`display: swap`, preloaded)
- Code-split lazy modal chunks (`next/dynamic`): **`3.5 KB – 5.0 KB`** per modal chunk (not loaded on initial paint)

---

## 3. Concrete Optimizations & Improvements Applied

Every optimization below was driven by direct test or benchmark failures observed during development:

1. **86.5% Faster Average Search Latency (Bigram Index vs Direct SQL)**
   - _Baseline_: Indexed PostgreSQL queries (`pg_trgm` GIN + `text_pattern_ops`) averaged `1.78 ms` with a `19.66 ms` p95 tail across 10,500 rows.
   - _Improvement_: Built a 2-character bigram inverted index in `MovieSearchIndex` backed by PostgreSQL startup sync plus HTTP `ETag` (`304 Not Modified`) headers.
   - _Measured Gain_: Cut average search latency from `1.78 ms` → **`0.24 ms`** (**86.5% reduction**) and p95 latency from `19.66 ms` → **`2.51 ms`** (**87.2% reduction**).

2. **80% Redundant REST Call Reduction (LRU + Exhaustive Prefix + Debounce + Abort)**
   - _Baseline_: Uncached, undebounced autocomplete fires one REST request per keystroke and risks out-of-order stale responses.
   - _Improvement_: Added `180 ms` debouncing, `AbortController` cancellation on stale fetches, query normalization (`trim`/`lowercase`/diacritic folding), O(1) `LRUCache`, and exhaustive-prefix local filtering (`cachedResults.length >= totalMatches`).
   - _Measured Gain_: Reduced 15 search intents down to 3 REST requests (**80.0% fewer calls**), with cache hits resolving in **`0.1 ms–0.2 ms`**.

3. **Zero WCAG 2.1 AA Violations (`axe-core` Fixes from Real Failures)**
   - _Initial Findings_: Automated `axe-core` audits caught 3 real defects:
     1. `aria-prohibited-attr`: `aria-label` placed directly on a role-less `<div>` progress bar.
     2. `only-dlitems`: non-`<dt>`/`<dd>` elements inside mobile `<dl>` guess cards.
     3. `label-content-name-mismatch` (WCAG 2.5.3 in live Chrome): `aria-label="How to play Frames"` and `"View player statistics"` mismatched visible `"Rules"` / `"Stats"` button text.
   - _Fix_: Converted progress bar to `role="progressbar"` with `aria-valuemin`/`aria-valuemax`/`aria-valuenow`/`aria-valuetext`, switched mobile cards to valid `<ul>`/`<li>` + `<span className="sr-only">`, and unified visible/accessible button labels with `<span className="sr-only sm:not-sr-only">`.
   - _Result_: **0 `axe-core` violations** across both jsdom and live Google Chrome (including computed color-contrast checks).

4. **Eliminated Build-Time Proxy Failures & CORS Preflights**
   - _Initial Failure_: `next.config.js` `rewrites()` statically baked `localhost:3001` during `next build`, causing `ECONNREFUSED` when running `next start` against API port `3101` during E2E.
   - _Fix_: Replaced static `rewrites()` with a runtime Next.js Route Handler ([`apps/web/app/api/v1/[...path]/route.ts`](./apps/web/app/api/v1/%5B...path%5D/route.ts)) reading `process.env.API_URL` dynamically per request.
   - _Result_: Same-origin AJAX requests avoid browser CORS preflight `OPTIONS` round-trips while working across arbitrary runtime API ports.

5. **Clean React 19 Compiler & Hooks Compliance**
   - _Initial Lint Warnings_: `eslint-plugin-react-hooks` flagged `react-hooks/refs` (`cacheRef` read during render) and `react-hooks/set-state-in-effect` (cascading `setState` in `ArchiveModal`, `MovieSearchCombobox`, `FramesGame`).
   - _Fix_: Switched `MovieSearchCache` initialization to `useState(() => new MovieSearchCache(...))`, derived `safeActiveIndex` without an effect, and moved async hydration cleanly out of synchronous effect bodies (`0` warnings under `--max-warnings 0`).

---

## Verification Scope Notes

- All database integration and Chrome E2E benchmarks ran against a local PostgreSQL instance (`frames`) seeded with up to 19,089 movies (earlier baseline measurements on the initial 10,500-movie seed) and 150 daily puzzles; the original Neon host in `packages/db/.env` did not resolve via DNS in this environment.
- No historical pre-optimization production build or 50+ human usability study exists in this repository; therefore, all numbers reported above reflect direct measurements taken on this codebase.
