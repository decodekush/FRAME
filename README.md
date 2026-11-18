# Frames — Daily Movie Guessing Game

**Frames** is a full-stack, responsive daily cinema deduction game inspired by **Wordle** (daily puzzle cadence, 10-attempt limit, streaks, spoiler-free emoji sharing) and **Spotle** (8-attribute similarity clues). Players search an indexed catalog of **10,500+ films** in real time with sub-50ms server latency and client-side LRU caching + debouncing.

---

## Features

- **Daily & Archive Gameplay**: One shared daily film per UTC date (keyed relative to launch date `2026-09-06`), plus a playable archive of past puzzles and local streak/guess-distribution persistence.
- **8-Attribute Deduction Engine**: Evaluates **Release Year**, **Genres**, **Box Office**, **MPAA Rating**, **Critics Score**, **Studio** (including parent conglomerate matching), **Director**, and **Top Cast** with exact (`Green`), close/partial (`Amber`), miss (`Slate`), and directional (`↑ Higher` / `↓ Lower`) cues.
- **Sub-50ms Search Across 10,500+ Films**: PostgreSQL (`pg_trgm` GIN + `text_pattern_ops` B-tree) persistence paired with an in-memory bigram inverted index (`MovieSearchIndex`) and HTTP `ETag` / `304 Not Modified` caching.
- **Client LRU Caching & Debouncing**: `MovieSearchCache` combines an O(1) Least Recently Used cache, exhaustive-prefix local filtering, 180ms input debouncing, and `AbortController` request cancellation.
- **Web Standards & WCAG 2.1 AA Accessibility**: Full WAI-ARIA 1.2 combobox/listbox navigation (`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Escape`, `/` shortcut), `aria-live` polite announcements, focus-trapped dialogs, non-color-only badge symbols (`✓`, `~`, `↑`, `↓`, `✕`), and responsive zero-overflow mobile cards + desktop table.
- **SSR + Asset Optimization**: Server-side rendered initial page shell, preloaded `Geist` variable WOFF fonts, Tailwind CSS v4, runtime same-origin `/api/v1/[...path]` proxy (no browser CORS preflights), and lazy-loaded secondary modals via `next/dynamic`.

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
    PG[("PostgreSQL (10,500 Movies, pg_trgm + text_pattern_ops, 150 DailyPuzzles)")]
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
  ServerVal --> Bigram["MovieSearchIndex Bigram Lookup (<3ms across 10,500+ records)"]
  Bigram --> StoreCache["Store in Client LRUCache (Capacity 250, TTL 5m)"]
  StoreCache --> Render["Render Accessible Listbox + Live Telemetry"]
```

### 3. Daily Guess Evaluation & Anti-Spoiler Lifecycle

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

  Player->>Web: Selects movie guess from ARIA Combobox
  Web->>API: POST /api/v1/guesses { movieId, puzzleDate, guessNumber }
  API->>API: Zod validation (movieId pattern, date bounds, guessNumber 1..10)
  API->>DB: Fetch guessed Movie + target DailyPuzzle.movie
  API->>API: evaluateGuess(guess, target) across 8 attributes

  alt won == true OR guessNumber == 10
    API->>DB: Atomically increment DailyPuzzle plays / wins / totalGuesses
    API-->>Web: 200 { won, isGameOver: true, evaluation, answer }
  else game continues
    API-->>Web: 200 { won: false, isGameOver: false, evaluation } (answer omitted)
  end

  Web->>Web: Update GuessBoard, ClueSummaryBar, aria-live region & localStorage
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

3. **Create database schema and seed 10,500+ movies**:

   ```bash
   createdb frames
   pnpm db:push
   pnpm db:seed
   ```

   `pnpm db:seed` creates `pg_trgm` and `text_pattern_ops` indexes and idempotently seeds **10,500 movies** and **150 daily puzzles**.

4. **Start the development servers**:

   ```bash
   pnpm dev
   ```
   - Frontend: `http://localhost:3000`
   - REST API: `http://localhost:3001`

5. **Production build & start**:
   ```bash
   pnpm build
   pnpm --filter api start
   pnpm --filter web start
   ```

### Keyboard Shortcuts & Gameplay Controls

- Press `/` anywhere on the page to jump focus directly to the movie search combobox.
- Use `ArrowUp` / `ArrowDown` / `Home` / `End` to browse search suggestions, `Enter` to submit the highlighted movie, and `Escape` to close the dropdown or any open modal.
- Use the header buttons (**Rules**, **Archive**, **Stats**, **Cache**) to review attribute rules, replay past daily puzzles, inspect local win streaks/guess distributions, or view live LRU cache hit-rate and latency telemetry.

---

## REST API Reference (`/api/v1`)

| Method & Path                | Description                                                            | Validation & Caching                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/health`         | Verifies PostgreSQL connectivity and returns `catalogCount`            | `Cache-Control: no-store`                                                                                    |
| `GET /api/v1/movies/search`  | Search 10,500+ films (`q`, `limit` 1–25, optional `yearFrom`/`yearTo`) | Zod validated (`400` on invalid), `ETag` / `304`, `Cache-Control: public, max-age=60`, `X-Search-Latency-Ms` |
| `GET /api/v1/movies/:id`     | Fetch single movie DTO by ID                                           | Safe ID regex validated, `404` if missing, `Cache-Control: public, max-age=300`                              |
| `GET /api/v1/puzzle/daily`   | Fetch daily puzzle metadata & community stats (`?date=YYYY-MM-DD`)     | Valid calendar & date-range checked; never exposes answer                                                    |
| `GET /api/v1/puzzle/archive` | Paginated list of past puzzles (`page`, `pageSize` 1–50)               | Zod validated; `Cache-Control: public, max-age=60`                                                           |
| `POST /api/v1/guesses`       | Evaluate guess `{ movieId, puzzleDate?, guessNumber }`                 | Zod validated, returns 8-attribute comparison; reveals `answer` only when `won \|\| isGameOver`              |

---

## Testing & Verification

Full testing methodology, benchmark results, accessibility audits, and optimization comparisons are documented in [testresult.md](./testresult.md).

```bash
pnpm check-types   # TypeScript checks across all packages and apps
pnpm lint          # ESLint (--max-warnings 0) across all workspaces
pnpm build         # Production builds (@repo/shared, @repo/db, api, web)
pnpm test          # Unit + PostgreSQL/Express integration + React/axe-core tests (37 tests)
pnpm test:e2e      # Production Chrome E2E, Web Vitals LCP/CLS/TTFB & computed axe-core audit
```
