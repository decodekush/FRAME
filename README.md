# Frames — Daily Movie Guessing Game

Frames is a responsive full-stack daily movie deduction game combining **Wordle** daily puzzle mechanics with **Spotle**-style multi-attribute comparison feedback across an indexed catalog of **10,500+ films**.

## Architecture

This Turborepo monorepo is organized into modular apps and shared packages:

- **`apps/web`** — Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 frontend:
  - Server-Side Rendered (SSR) initial game shell for fast Largest Contentful Paint (LCP)
  - Full WAI-ARIA 1.2 Combobox (`role="combobox"`, `role="listbox"`, `aria-activedescendant`, keyboard navigation, screen-reader `aria-live` announcements, and WCAG 2.1 AA focus/label compliance)
  - Responsive layout: semantic comparison `<table>` on tablet/desktop and zero-overflow card grid on mobile (`375px+`)
  - Client-side O(1) **LRU Cache** + **exhaustive-prefix local narrowing** + **180ms debouncing** + `AbortController` AJAX cancellation
  - Lazy-loaded secondary modals (`Rules`, `Archive`, `Stats`, `Cache Telemetry`) via `next/dynamic`
  - Runtime `/api/v1/[...path]` proxy route eliminating browser CORS preflight overhead
- **`apps/api`** — Node.js + Express 5 + TypeScript REST API:
  - Strict server-side request validation via Zod (`params`, `query`, `body`)
  - In-memory bigram inverted search index backed by PostgreSQL (`pg_trgm` + `text_pattern_ops` indexes) delivering `<50ms` queries across 10,500+ records
  - HTTP caching (`ETag`, `If-None-Match` -> `304 Not Modified`, `Cache-Control`), `gzip` compression, security headers, sliding-window rate limiting, and `X-Search-Latency-Ms` / `X-Response-Time` instrumentation
  - Server-side secret protection: daily puzzle target attributes are never returned until the player wins or exhausts all 10 guesses
- **`packages/shared`** — Shared TypeScript domain types, Spotle/Wordle 8-attribute comparison engine, `LRUCache` / `MovieSearchCache`, Unicode title normalization, and Zod validation schemas
- **`packages/db`** — Prisma + PostgreSQL data layer with 10,500+ seeded movie records (`CURATED_MOVIES` + deterministic catalog generator) and rolling `DailyPuzzle` schedule
- **`packages/ui`**, **`packages/eslint-config`**, **`packages/typescript-config`** — Shared UI and monorepo tooling

## Game Rules

Players have **10 guesses** to identify each daily film across **8 attributes**:

| Attribute | Exact (`Green`) | Close / Partial (`Amber`) | Directional Hint |
| --- | --- | --- | --- |
| **Year** | Exact year | Within ±5 years | `↑ Higher` / `↓ Lower` |
| **Genres** | Exact set | ≥1 shared genre | — |
| **Box Office** | Exact gross | Within ±25% (or $25M) | `↑ Higher` / `↓ Lower` |
| **Rating** | Exact MPAA rating | Adjacent MPAA tier | `↑ Stricter` / `↓ Milder` |
| **Score** | Within ±0.05 | Within ±0.8 | `↑ Higher` / `↓ Lower` |
| **Studio** | Exact studio | Same parent conglomerate | — |
| **Director** | Exact match | Shared co-director | — |
| **Top Cast** | Exact set | ≥1 shared cast member | — |

## REST API Endpoints (`/api/v1`)

- `GET /api/v1/health` — Database health and catalog count check
- `GET /api/v1/movies/search?q=<query>&limit=<1..25>&yearFrom=<year>&yearTo=<year>` — Validated low-latency catalog search with `ETag` and `X-Search-Latency-Ms`
- `GET /api/v1/movies/:id` — Validated movie record lookup
- `GET /api/v1/puzzle/daily?date=YYYY-MM-DD` — Daily puzzle metadata and community stats (without leaking the answer)
- `GET /api/v1/puzzle/archive?page=<n>&pageSize=<n>` — Paginated past daily puzzles
- `POST /api/v1/guesses` — Server-side validated guess evaluation (`{ movieId, puzzleDate?, guessNumber }`)

## Local Setup

1. **Install dependencies**:
   ```bash
   pnpm install
   ```
2. **Configure environment files**:
   - Copy `packages/db/.env.example` to `packages/db/.env` and set `DATABASE_URL` to your PostgreSQL instance.
   - Optional: copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`.
3. **Push schema & seed 10,500+ movies**:
   ```bash
   pnpm db:push
   pnpm db:seed
   ```
4. **Run development servers**:
   ```bash
   pnpm dev
   ```
   - Web app: `http://localhost:3000`
   - REST API: `http://localhost:3001`

## Verification & Testing

- **Type-check all workspaces**: `pnpm check-types`
- **Lint all workspaces (`--max-warnings 0`)**: `pnpm lint`
- **Build all apps & packages**: `pnpm build`
- **Run unit & integration test suites** (`packages/shared`, `packages/db`, `apps/api`, `apps/web`): `pnpm test`
- **Run real-browser Chrome E2E, Web Vitals LCP & axe-core audit**: `pnpm test:e2e`
