# Frames — Product Strategy, Behavioral Psychology & Business Economics

Why does a minimalist web application that deliberately **limits users to a single puzzle per day** outperform endless-content apps on long-term retention, organic growth, and user loyalty?

This document analyzes **Frames** through the combined lens of **Behavioral Psychology**, **Product Management**, **Business Economics**, and **Systems Architecture** — connecting human cognitive triggers directly to concrete engineering decisions implemented in this codebase.

---

## Executive Thesis

Most consumer apps chase immediate session duration ("Time Spent") using infinite feeds and unlimited levels. Paradoxically, **unlimited supply often destroys long-term retention**: players binge through dozens of puzzles on Day 1, hit **hedonic adaptation** and **decision fatigue**, and churn permanently by Day 4.

Inspired by **Wordle** (NYT Games), **Duolingo**, and **LeetCode's Daily Coding Challenge**, Frames applies **disciplined scarcity** paired with **structured forgiveness**:

1. **Strict 1-Puzzle-Per-Day Cadence** creates global synchronization, eliminates choice paralysis, and cuts sessions cleanly before dopamine saturation sets in.
2. **Fire Streaks (`🔥`) + Monthly Calendar Heatmaps** leverage Kahneman & Tversky's **Loss Aversion** and the **Zeigarnik Effect** to convert a casual game into a morning/evening micro-habit.
3. **A Controlled 7:1 Virtual Coin Economy (`+10` win / `-70` missed-day unlock)** solves the single biggest retention cliff of streak-based products — **"habit collapse"** after an unavoidable missed day — without trivializing consistency.
4. **Hint-First Tie-Breaking Scoring** introduces an ongoing risk-reward skill ceiling for competitive players.
5. **Multicultural Coverage (19,089 Hollywood + Bollywood + World Films)** and **sub-50ms search** ensure *technical latency never breaks psychological flow*.

```mermaid
flowchart LR
  Cue["Daily UTC Reset & Social Grid Exposure"] --> Ability["Low-Friction Entry (<170ms LCP, <50ms Bigram Search, Poster Visuals)"]
  Ability --> Loop["10-Guess 8-Attribute Deduction + Optional Hints"]
  Loop --> Outcome{"Solved?"}
  Outcome -- "Yes" --> Reward["Variable Dopamine + Emoji Grid Share + 10 Coins + Precision Score"]
  Reward --> Streak["🔥 Streak Increment + Monthly & 30–365d Badge Progress"]
  Reward --> Viral["Zero-CAC Social Currency (Spoiler-Free Grid -> Friends Play Today's Same Film)"]
  Outcome -- "Missed Day" --> Shield{"Coins >= 70?"}
  Shield -- "Yes" --> Unlock["Spend 70 Coins on Calendar -> Recover Continuity & Prevent Churn"]
  Shield -- "No" --> Motivation["Solve 7 Daily Games to Earn Recovery Balance"]
```

---

## 1. The Scarcity Paradox: Why One Movie a Day Sustains Users Longer

| Product Dimension | Unlimited Archive Mode | Strict Daily-Only Mode (Frames) | Behavioral & Business Effect |
| :--- | :--- | :--- | :--- |
| **Session End State** | Fatigue / boredom ("I played 15 movies and got tired of it") | Intentional cliffhanger ("Done in 3 minutes — wait for tomorrow") | Preserves **marginal utility** of each puzzle across months rather than days |
| **Decision Load** | High ("Which pack / era / puzzle should I click?") | Zero (Everyone gets deterministic `Puzzle #N`) | Eliminates pre-play drop-off (Hick's Law) |
| **Social Context** | Fragmented (Players are on different puzzles) | **Synchronized** (Global collective solves the same hidden film) | Turns private deduction into a shared daily watercooler topic |
| **Anticipation** | None (Infinite supply removes urgency) | Built-in UTC reset countdown (`FOMO`) | Drives predictable daily return spikes without paid re-engagement ads |

### Psychological Mechanics at Play

1. **The Zeigarnik Effect (Open Loops):**
   Psychologist Bluma Zeigarnik demonstrated that incomplete or interrupted cognitive processes occupy working memory far longer than completed ones. Ending a crisp 2–4 minute game just as mastery peaks creates positive lingering anticipation for tomorrow's film — the exact opposite of binging fatigue.
2. **Preventing Hedonic Adaptation:**
   When a reward is infinitely available on demand, neural response flattens rapidly. Capping daily supply preserves the excitement of the daily reveal (`GameOutcomeBanner` + poster reveal).
3. **Synchronous Cultural Ritual:**
   Because [`puzzleService.ts`](./apps/api/src/services/puzzleService.ts) resolves today's puzzle deterministically for a UTC date (`LAUNCH_DATE_UTC = "2026-09-06"`), two friends across cities talking about *"today's clue #3"* are debating the **exact same puzzle**. Unlimited mode breaks that shared conversation instantly.

---

## 2. Applying Behavioral Models Directly to Frames

### A. The Fogg Behavior Model (`B = M × A × P`)

Stanford researcher BJ Fogg's formula states that a target behavior occurs only when **Motivation (`M`)**, **Ability (`A`)**, and a **Prompt (`P`)** converge simultaneously:

- **Motivation (`M`):** Cinema fandom spans generations and cultures. Including both Hollywood blockbusters and **Bollywood classics/hits** ([`bollywood-movies.ts`](./packages/db/src/data/bollywood-movies.ts)) paired with poster thumbnails unlocks emotional resonance for millions of users who immediately bounce if their favorite films return `"Not Found"`.
- **Ability (`A` — Pure Engineering Leverage):** High friction kills fragile daily habits before `M` can act. Frames treats frontend and backend latency as core product UX:
  - **SSR Initial Shell + Lazy Secondary Views:** Real Chrome `LCP` measured at **`96ms–168ms`** and `CLS = 0` ensures near-instant playability on mobile coffee-break sessions.
  - **Sub-50ms Autocomplete & Client LRU + Prefix Caching:** Prevents typing lag across **19,089 titles** while cutting redundant REST requests by **`>=70%`** (`80%` observed in benchmarks).
  - **Poster Thumbnails alongside Titles:** Instant visual disambiguation reduces cognitive load when two films share similar names (e.g., remakes or sequels).
- **Prompt (`P`):**
  - *External Prompts:* Friends pasting spoiler-free emoji grids (`Frames #104 — 3/10`) in WhatsApp/Slack/X, or seeing an unfilled today-tile on the calendar.
  - *Internal Prompts:* Morning coffee, metro commute, or bedtime wind-down routines paired with protecting the 🔥 streak.

### B. Nir Eyal's Hook Model

1. **Trigger:** Spoiler-free share grid from peers or the user's own streak habit.
2. **Action:** Focus `/` -> type partial movie name -> select with poster preview -> get immediate 8-attribute feedback.
3. **Variable Reward (Three Reinforcers):**
   - *Reward of the Hunt:* Every wrong guess narrows year bounds, studio conglomerates, genres, and cast intersections ([`ClueSummaryBar.tsx`](./apps/web/components/ClueSummaryBar.tsx)).
   - *Reward of the Tribe:* Posting the emoji grid without spoiling the answer; comparing Leaderboard rank.
   - *Reward of the Self:* Filling green tiles on the monthly calendar grid, advancing milestone progress bars (`30, 50, 100, 200, 300, 365` days), and banking `+10` coins.
4. **Investment (Increasing Switching Costs Over Time):**
   Signing in with Google or GitHub persists streaks, coins, earned monthly badges, and cumulative Leaderboard rank inside PostgreSQL ([`schema.prisma`](./packages/db/prisma/schema.prisma)). Leaving Frames means walking away from visible, hard-earned proof of consistency.

---

## 3. Loss Aversion, Habit Collapse & The `7:1` Economy Design

### The Vulnerability of Pure Streaks

Kahneman & Tversky's Prospect Theory shows that losses hurt roughly **twice as much** psychologically as equivalent gains please. That makes a **30-day streak** a powerful retention anchor — *until life intervenes*. A single missed day caused by travel, illness, or an exam resets `currentStreak` to `0`, triggering the **"what-the-hell effect"**: the player feels their effort was erased and stops returning altogether.

*Reference Benchmark:* Duolingo's internal A/B testing famously showed that adding Streak Freeze buffers actually **increased daily active learners** by softening catastrophic churn cliffs while maintaining daily urgency.

### How Frames Solves It: Controlled Forgiveness (`10` Earn vs. `70` Unlock)

Modeled after LeetCode's Time Travel Ticket economics and enforced server-side in [`packages/shared/src/scoring.ts`](./packages/shared/src/scoring.ts) and [`apps/api/src/services/gamificationService.ts`](./apps/api/src/services/gamificationService.ts):

- **Coin Faucet (`COINS_PER_WIN = 10`):** Solving a live puzzle awards `+10` coins atomically upon completion.
- **Coin Sink (`MISSED_DAY_UNLOCK_COST = 70`):** Clicking a past missed day on the monthly calendar allows the user to pay `70` coins to unlock and solve that specific date (`status = "unlocked"`, `isMissedDayUnlock = true`).

**Why `7:1` Is the Economic Sweet Spot:**
1. **No Cheap Loopholes:** Unlocking 1 missed day costs **7 full daily wins** — virtually a week of disciplined play. A casual user cannot binge through months of missed puzzles on a whim; daily attendance remains vastly cheaper and more prestigious.
2. **Earning a Safety Net Takes Consistency:** Reaching the first `70`-coin buffer requires solving 7 puzzles, establishing a week-long habit *before* unlocking the safety valve.
3. **Rescuing Monthly Perfection Badges:** A user on Day 24 of a perfect month who unexpectedly misses Day 25 can spend `70` banked coins to complete the puzzle and preserve their `Monthly Perfection` badge eligibility — turning a high-churn moment into a rewarding coin sink.
4. **Atomic Integrity:** Coin debits (`where: { id: userId, coins: { gte: 70 } }`), streak recomputation (`recomputeStreaks`), and unique constraints (`@@unique([userId, puzzleDate])`) run inside PostgreSQL `$transaction` blocks so double-spends or replay farming are mathematically impossible.

---

## 4. Algorithmic Competition: Hint-First Precision Scoring

Simple leaderboards sorted only by `Total Wins` suffer from **rank stagnation**: dozens of active players tie on wins, making daily efficiency feel meaningless.

Frames solves this via a transparent multi-factor algorithm (`computePuzzleScore` in [`packages/shared/src/scoring.ts`](./packages/shared/src/scoring.ts)):

$$\text{Score} = \max\Big(100,\; 1000 - (\text{guesses} - 1) \times 75 - \text{hintsUsed} \times 160 + \min(\text{streak}, 30) \times 10\Big)$$

And **Leaderboard tie-breaking hierarchy** (`getLeaderboard` in [`gamificationService.ts`](./apps/api/src/services/gamificationService.ts)):
1. **Total Cumulative Score** (descending)
2. **Lowest Average Hints Used** (`avgHintsUsed` ascending — *primary tie-breaker*)
3. **Lowest Average Guesses** (`avgGuesses` ascending)
4. **Longest Max Streak** (`maxStreak` descending)

### Strategic Trade-Off Psychology

Each progressive hint costs **`160` points** cleanly (`> 2` extra guesses worth of penalty) AND raises the player's `avgHintsUsed` tie-breaker average. This splits player motivation into two healthy strategies every session:
- **Preservationists** burn a hint on guess #8 to protect their 🔥 streak and collect `+10` coins.
- **Purists** refuse hints under pressure to beat tied rivals on `Avg Hints`.

---

## 5. Organic Growth & Business Economics

### 1. Zero-CAC Viral Loop (`K-Factor` Mechanics)

The NYT Wordle acquisition (low seven-figure acquisition bringing **tens of millions** of organic visitors and record Games subscriber additions with negligible ad spend) demonstrated that **spoiler-free social output is a top-of-funnel growth engine**:

- **Zero Acquisition Friction:** Guests can immediately play today's daily movie without registering an account ([`FramesGame.tsx`](./apps/web/components/FramesGame.tsx)). Registration (`Google / GitHub OAuth`) is prompted **only after value is demonstrated** (saving streaks, banking `+10` coins, appearing on the leaderboard).
- **Zero-Spoiler Intrigue:** Clicking `Share Result` outputs an abstract grid (`🟩🟨⬜`) rather than spoiling the movie title — converting friend-group messages into organic curiosity clicks (`K = invites × conversion`).

### 2. Retention Benchmarks & North-Star KPI Framework

| Funnel Stage | Key Product Metric | Implemented Lever in Frames |
| :--- | :--- | :--- |
| **Activation** | % of first-time visitors submitting `>= 1` guess | Sub-200ms SSR LCP, instant autofocus search, zero mandatory signup wall |
| **Auth Conversion** | % of solved guests authenticating via OAuth | Post-win reward prompt (`"+10 coins ready to bank"`), 1-click Google/GitHub auth |
| **Habit Stickiness** | `DAU / MAU` ratio (Target `>30%` like top daily puzzle games) | Single daily film, 🔥 streak visibility, evening Zeigarnik calendar gaps |
| **Churn Recovery** | D30 Retention after first missed day | `70`-coin calendar unlock rescues streak/month-badge collapses |
| **Organic Acquisition** | Viral `K-factor` (new users per active sharer) | Spoiler-free clipboard grid + synchronous global puzzle identity |

### 3. Monetization Philosophy & What **Not** to Break

Wordle and NYT Games succeeded precisely by **protecting the core daily ritual from intrusive friction**:
- **Anti-Patterns Avoided:** No interstitial video ads between guesses, no paywalling today's daily movie, no selling unlimited plays or "extra hints for cash" (which destroys leaderboard fairness and cheapens the streak).
- **Sustainable Business Optionality:**
  1. **Ecosystem Top-of-Funnel / Subscription Anchor:** Use Frames' daily low-CAC traffic to retain users across a broader media/cinema platform (reviews, streaming guides, watchlist sync — mirroring NYT All-Access Bundle economics).
  2. **Thematic Branded / Studio Sponsorship Days:** Non-intrusive *"Opening Weekend Spotlight"* curations that keep the exact deduction rules intact while monetizing high-intent cinephile impressions.
  3. **Cosmetic Profile Customization:** Non-competitive profile frames, cinema badges, or collectible posters earned through coins without creating pay-to-win advantages.

---

## 6. How Technical Engineering Directly Drives Business Retention

Product metrics never exist in a vacuum; architecture choices dictate behavioral conversion:

| Technical Capability | Measured Implementation Detail | Product & Retention Outcome |
| :--- | :--- | :--- |
| **Bigram Inverted Index + Client LRU Cache** | `<3ms` server lookup, `>=70%` client REST reduction across **19,089** films | Eliminates typing hesitation during Fogg's **Ability (`A`)** window |
| **Server-Side Answer Secrecy & Acid Transactions** | Secret target movie stays hidden until solve/guess #10; atomic `$transaction` awards | Prevents inspect-element cheating & coin duplication, keeping Leaderboard legitimacy intact |
| **SVG Poster Micro-Thumbnails (`naturalWidth > 0`)** | Deterministic immutable-cached SVG posters via `/api/v1/movies/:id/poster` | Builds delight, disambiguates homonyms, and boosts visual recall |
| **WCAG 2.1 AA Accessibility & Mobile Cards** | `0` `axe-core` violations across desktop & `375px` mobile | Expands usable market cleanly across keyboard-only & mobile-commuter audiences |
