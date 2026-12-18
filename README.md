# Frames — Daily Movie Guessing Game

**Frames** is a full-stack, responsive daily cinema deduction game inspired by **Wordle** (strict once-a-day cadence, 10-attempt limit, 🔥 streaks, spoiler-free emoji sharing), **Spotle** (8-attribute similarity clues), and **LeetCode** (monthly completion calendar, virtual coins, missed-day recovery tickets, and milestone badges). Players search an indexed catalog of **19,089 Hollywood, Bollywood, and World Cinema films** with SVG movie poster thumbnails, sub-50ms search latency, and client-side LRU caching + debouncing.

> **Product & Behavioral Economics Deep Dive:** See [`PRODUCT_AND_BEHAVIORAL_ANALYSIS.md`](./PRODUCT_AND_BEHAVIORAL_ANALYSIS.md) for a detailed PM + Systems Engineering analysis on why a strict single-puzzle-per-day constraint sustains long-term retention (scarcity, Zeigarnik Effect, Loss Aversion, Fogg's `B = MAP`, the `7:1` coin-sink equilibrium, and NYT/Wordle acquisition economics).

---

## Features

- **Strict Daily-Only Gameplay & Calendar Recovery**: One shared daily film per UTC date (`LAUNCH_DATE_UTC = 2026-09-06`). Past missed days are locked by default (`403 MISSED_DAY_LOCKED`) and can only be unlocked from your personal monthly calendar using **70 coins** earned from daily wins (**+10 coins** each).
- **Hollywood + Bollywood Catalog & SVG Posters**: **19,089 seeded films** including curated Bollywood cinema across eras and Indian conglomerate studio matching, paired with immutable genre-themed SVG poster thumbnails (`GET /api/v1/movies/:id/poster`) across search suggestions, guess rows, and outcome reveals.
- **Gamification, Fire Streaks, Badges & Hint-First Leaderboard**:
  - **🔥 Fire Streaks & LeetCode-Style Monthly Calendar**: Visual completed vs. missed vs. coin-unlocked days.
  - **Monthly Perfection & Milestone Badges**: Automatic badges for completing every eligible puzzle in a calendar month and hitting **30, 50, 100, 200, 300, and 365** daily solves.
  - **3 Progressive Hints & Tie-Breaker Scoring**: Precision score (`1000` base, `-75`/extra guess, `-160`/hint, streak bonus) where leaderboard ties break by **lowest average hints used**, then fewest guesses, then longest streak.
- **Google & GitHub OAuth (+ Local Dev Fallback)**: Real OAuth 2.0 flows with `HttpOnly` SHA-256 session cookies (`frames_session`), plus configurable local sandbox fallback sign-in for development.
- **8-Attribute Deduction Engine**: Evaluates **Release Year**, **Genres**, **Box Office**, **MPAA Rating**, **Critics Score**, **Studio** (including Hollywood & Bollywood parent conglomerates), **Director**, and **Top Cast** with exact (`Green`), close/partial (`Gold`), miss (`Charcoal`), and directional (`↑ Higher` / `↓ Lower`) cues.
- **Sub-50ms Search Across 19,089 Films**: PostgreSQL (`pg_trgm` GIN + `text_pattern_ops` B-tree) persistence paired with an in-memory bigram inverted index (`MovieSearchIndex`) and HTTP `ETag` / `304 Not Modified` caching.
- **Client LRU Caching & Debouncing**: `MovieSearchCache` combines an O(1) Least Recently Used cache, exhaustive-prefix local filtering, 180ms input debouncing, and `AbortController` request cancellation.
- **Web Standards, Matte Noir UI & WCAG 2.1 AA Accessibility**: Matte charcoal obsidian UI (`#0a0a0c`), full WAI-ARIA 1.2 combobox/listbox navigation (`/` shortcut), `aria-live` polite announcements, focus-trapped modals, zero horizontal overflow across desktop & `375px` mobile, and `0` `axe-core` violations.

---

## Architecture Diagrams

### 1. System & Monorepo Architecture

```mermaid
flowchart TB
  User["Player Browser (Desktop 1280px / Mobile 375px)"]

  subgraph WebApp["apps/web — Next.js 16 + React 19 + Tailwind CSS v4"]
    SSR["SSR Shell (app/page.tsx)"]
    Combobox["ARIA Combobox + useDebouncedMovieSearch"]
    Cache["Client MovieSearchCache (O(1) LRU + Prefix Narrowing)"]
    Board["GuessBoard + ClueSummaryBar + Lazy Modals"]
    Proxy["Runtime Proxy Route (/api/v1/[...path])"]
  end

  subgraph ApiApp["apps/api — Node.js + Express 5"]
    MW["Middleware: RequestId, Security Headers, Compression, Rate Limit"]
    Zod["Zod Request Validation (Query, Params, Body)"]
    SearchIdx["MovieSearchIndex (Bigram Inverted Index)"]
    PuzzleSvc["PuzzleService (Secret-Safe Guess Evaluation)"]
  end

  subgraph SharedPkg["packages/shared — @repo/shared"]
    Engine["evaluateGuess, deriveKnownClues, generateShareGrid"]
    Norm["normalizeTitle, scoreSearchMatch, LRUCache, Zod Schemas"]
  end

  subgraph DbPkg["packages/db — @repo/db + PostgreSQL"]
    Prisma["Prisma Client + BigInt DTOs"]
    PG[("PostgreSQL (19,089 Movies, Users/Sessions/Badges, 150 DailyPuzzles)")]
  end

  User --> SSR
  User --> Combobox
  Combobox <--> Cache
  Combobox -->|AJAX fetch + AbortController| Proxy
  Board -->|localStorage persistence| User
  Proxy --> MW --> Zod
  Zod --> SearchIdx
  Zod --> PuzzleSvc
  SearchIdx --> Prisma
  PuzzleSvc --> Prisma
  Prisma --> PG
  WebApp -.-> SharedPkg
  ApiApp -.-> SharedPkg
  DbPkg -.-> SharedPkg
```

### 2. Low-Latency Search & Client LRU Caching Flow

```mermaid
flowchart TD
  Keystroke["User Types Query (e.g. 'interstellar')"] --> Normalize["normalizeSearchQuery(): NFKD + lowercase + trim"]
  Normalize --> Cancel["Cancel Pending Debounce Timer & Abort In-Flight Fetch"]
  Cancel --> EmptyCheck{"Empty Query?"}
  EmptyCheck -- Yes --> Clear["Clear Results"]
  EmptyCheck -- No --> ExactHit{"Exact Hit in O(1) LRUCache?"}
  ExactHit -- Yes --> ReturnExact["Return Cached Results (~0.1ms, 0 REST calls)"]
  ExactHit -- No --> PrefixHit{"Exhaustive Shorter Prefix Cached?"}
  PrefixHit -- Yes --> FilterLocal["Filter & Re-Score Locally (~0.2ms, 0 REST calls)"]
  PrefixHit -- No --> Debounce["Wait 180ms Debounce Window"]
  Debounce --> FetchAPI["GET /api/v1/movies/search?q=...&limit=10 (If-None-Match ETag)"]
  FetchAPI --> ServerVal["Express Zod Validation (400 on invalid input)"]
  ServerVal --> Bigram["MovieSearchIndex Bigram Lookup (<3ms across 19,089 records)"]
  Bigram --> StoreCache["Store in Client LRUCache (Capacity 250, TTL 5m)"]
  StoreCache --> Render["Render Accessible Listbox + Live Telemetry"]
```

### 3. Strict Daily Evaluation, Coin Recovery & Gamification Lifecycle

```mermaid
sequenceDiagram
  autonumber
  actor Player
  participant Web as Next.js Web App
  participant API as Express 5 REST API
  participant DB as PostgreSQL (@repo/db)

  Web->>API: GET /api/v1/puzzle/daily (SSR / Mount)
  API->>DB: Load DailyPuzzle metadata & stats (never returns target Movie)
  API-->>Web: 200 DailyPuzzleSummary (#puzzleNumber, maxGuesses=10, stats)

  Player->>Web: Selects movie guess (optional Cookie auth + Hints)
  Web->>API: POST /api/v1/guesses { movieId, puzzleDate?, guessNumber }
  API->>API: Zod validation + strict missed-day lock check (403 if un-unlocked past date)
  API->>DB: Fetch guessed Movie + target DailyPuzzle.movie
  API->>API: evaluateGuess(guess, target) across 8 attributes

  alt won == true OR guessNumber == 10
    API->>DB: $transaction: update PuzzleAttempt, +10 coins, computePuzzleScore, streaks, badges
    API-->>Web: 200 { won, isGameOver: true, evaluation, answer, coinsEarned, scoreEarned }
  else game continues
    API-->>Web: 200 { won: false, isGameOver: false, evaluation } (answer omitted)
  end

  Web->>Web: Update GuessBoard, ClueSummaryBar, aria-live region & localStorage
```

### 4. Gamification Economy, Calendar Recovery & Hint-First Leaderboard

```mermaid
flowchart TD
  SignIn["Google / GitHub OAuth or Local Fallback Session"] --> Dash["User Dashboard: Monthly Calendar + 🔥 Streak + Coins"]
  Dash --> Today["Play Today's Strict Daily Film"]
  Dash --> Missed{"Missed Past Day on Calendar?"}

  Missed -->|"Spend 70 Coins"| Unlock["POST /api/v1/calendar/unlock (Atomic Debit)"]
  Unlock --> PlayUnlocked["Play Unlocked Past Day & Restore Continuity"]

  Today --> Outcome{"Solved Within 10 Guesses?"}
  PlayUnlocked --> Outcome

  Outcome -->|"Yes"| Award["Atomic $transaction: +10 Coins + Precision Score + Badges"]
  Award --> Rank["Leaderboard Sort: Total Score DESC -> Avg Hints ASC -> Avg Guesses ASC"]
```

---

## Attribute Comparison Rules

Players have **10 guesses** per puzzle. Each guessed film is compared against the hidden target across 8 attributes:

| Attribute      | Exact (`Green ✓`)   | Close / Partial (`Amber ~ / ↑ / ↓`)                           | Miss (`Slate ✕ / ↑ / ↓`)            |
| -------------- | ------------------- | ------------------------------------------------------------- | ----------------------------------- |
| **Year**       | Same release year   | Within `±5` years (`↑` / `↓`)                                 | More than 5 years apart (`↑` / `↓`) |
| **Genres**     | Identical genre set | `≥1` shared genre                                             | No shared genres                    |
| **Box Office** | Exact gross USD     | Within `±25%` (or `$25M` minimum margin) (`↑` / `↓`)          | Outside margin (`↑` / `↓`)          |
| **Rating**     | Exact MPAA rating   | Adjacent MPAA tier (`G ↔ PG ↔ PG-13 ↔ R ↔ NC-17`)             | Non-adjacent tier (`↑` / `↓`)       |
| **Score**      | Within `±0.05`      | Within `±0.8` (`↑` / `↓`)                                     | Difference `> 0.8` (`↑` / `↓`)      |
| **Studio**     | Exact studio        | Same parent conglomerate (e.g., Pixar ↔ Walt Disney Pictures) | Different studio group              |
| **Director**   | Exact match         | Shared co-director                                            | Different director                  |
| **Top Cast**   | Identical cast set  | `≥1` shared billed cast member                                | No shared cast                      |

---

## How to Use & Run Locally

### Prerequisites

- **Node.js** `>= 22` (`engines` notes `>=24`, verified on `v22.13.1`)
- **pnpm** `11.25.0+`
- **PostgreSQL** (`>= 14` with `pg_trgm` support)

### Setup Steps

1. **Install workspace dependencies**:

   ```bash
   pnpm install
   ```

2. **Configure environment variables**:
   - Copy [`packages/db/.env.example`](./packages/db/.env.example) to `packages/db/.env` and point `DATABASE_URL` to your PostgreSQL database.
   - Optionally copy [`apps/api/.env.example`](./apps/api/.env.example) and [`apps/web/.env.example`](./apps/web/.env.example) if customizing ports or API URLs.

3. **Create database schema and seed 19,089 movies**:

   ```bash
   createdb frames
   pnpm db:push
   pnpm db:seed
   ```

   `pnpm db:seed` creates `pg_trgm` and `text_pattern_ops` indexes and idempotently seeds **19,089 movies** (Hollywood, Bollywood, World Cinema), **150 daily puzzles**, and **6 demo leaderboard profiles**.

4. **Start the development servers**:

   ```bash
   pnpm dev
   ```
   - Frontend: `http://localhost:3000`
   - REST API: `http://localhost:3001` (supports real Google/GitHub OAuth keys in `.env` or local fallback login when `ALLOW_DEV_OAUTH_DEMO=true` / non-production)

5. **Production build & start**:
   ```bash
   pnpm build
   pnpm --filter api start
   pnpm --filter web start
   ```

### Keyboard Shortcuts & Gameplay Controls

- Press `/` anywhere on the page to jump focus directly to the movie search combobox.
- Use `ArrowUp` / `ArrowDown` / `Home` / `End` to browse search suggestions, `Enter` to submit the highlighted movie, and `Escape` to close the dropdown or any open modal.
- Switch tabs across **Play**, **Dashboard** (🔥 streak, 🪙 coins, monthly calendar + 70-coin missed-day unlock, and badges), and **Leaderboard**, or open **Rules**, **Stats**, and **Cache** telemetry.

---

## REST API Reference (`/api/v1`)

| Method & Path                     | Description                                                                        | Validation & Auth                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /api/v1/health`              | Verifies PostgreSQL connectivity and returns `catalogCount`                        | `Cache-Control: no-store`                                                                 |
| `GET /api/v1/auth/me`             | Current signed-in user + Google/GitHub OAuth & dev-fallback capability flags       | Reads `HttpOnly` `frames_session` cookie                                                  |
| `GET /api/v1/auth/google\|github` | Initiates Google / GitHub OAuth 2.0 flow with CSRF state cookie                    | `501` if OAuth secrets unset                                                              |
| `POST /api/v1/auth/dev-login`     | Local/sandbox fallback session login when OAuth credentials are unset              | Zod validated; disabled in production unless `ALLOW_DEV_OAUTH_DEMO=true`                |
| `POST /api/v1/auth/logout`        | Clears session cookie and deletes DB session row                                   | `Cache-Control: no-store`                                                                 |
| `GET /api/v1/movies/search`       | Search 19,089 films (`q`, `limit` 1–25, optional `yearFrom`/`yearTo`)              | Zod validated, `ETag` / `304`, `Cache-Control: public, max-age=60`, `X-Search-Latency-Ms` |
| `GET /api/v1/movies/:id/poster`   | Immutable genre-styled SVG movie poster thumbnail                                  | `image/svg+xml`, `ETag`, `Cache-Control: public, max-age=31536000, immutable`             |
| `GET /api/v1/puzzle/daily`        | Fetch daily puzzle metadata & community stats (`?date=YYYY-MM-DD`)                 | Never exposes secret target movie                                                         |
| `POST /api/v1/puzzle/hint`        | Reveal progressive clue (`1..3`) for today's or an unlocked puzzle                 | Requires unlocked attempt for past dates; updates DB `hintsUsed` if signed in             |
| `POST /api/v1/guesses`            | Evaluate guess; awards `+10` coins, score, streaks & badges atomically on daily win | `403 MISSED_DAY_LOCKED` for un-unlocked past dates; hides answer until terminal state     |
| `GET /api/v1/user/dashboard`      | Profile summary, active puzzle attempt, badges, rank, and monthly calendar         | Auth required (`401` if unauthenticated)                                                  |
| `GET /api/v1/user/calendar`       | Monthly calendar day states (`solved`, `missed`, `unlocked`, `today_*`)            | Auth required; Zod `year`/`month` validation                                              |
| `POST /api/v1/calendar/unlock`    | Atomically spends `70` coins to unlock a missed past date for replay               | Auth required; PostgreSQL transaction prevents double-spend (`409` on insufficient coins) |
| `GET /api/v1/leaderboard`         | Global standings sorted by `totalScore`, tie-broken by lowest `avgHintsUsed`       | Public read; marks `currentUserRank` when signed in                                       |

---

## Testing & Verification

Full testing methodology, measured benchmarks, accessibility audits, and optimization comparisons are documented in [testresult.md](./testresult.md).

```bash
pnpm check-types   # TypeScript checks across all packages and apps
pnpm lint          # ESLint (--max-warnings 0) across all workspaces
pnpm build         # Production builds (@repo/shared, @repo/db, api, web)
pnpm test          # Unit + PostgreSQL/Express integration + React/axe-core tests (41 tests)
pnpm test:e2e      # Production Chrome E2E, Web Vitals LCP/CLS/TTFB & computed axe-core audit
```
