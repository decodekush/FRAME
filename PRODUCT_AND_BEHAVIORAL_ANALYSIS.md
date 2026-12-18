# Frames — Product Strategy, Behavioral Psychology & Business Economics

Why does a minimalist web application that deliberately **limits users to a single puzzle per day** outperform endless-content apps on long-term retention, organic growth, and user loyalty?

This document analyzes **Frames** through **Behavioral Psychology**, **Product Management**, **Virtual Economy Design**, and **Systems Architecture** — illustrated visually so each loop can be understood at a glance directly from the diagrams.

---

## System & Behavioral Flywheel (Overview)

```mermaid
flowchart LR
  subgraph TriggerZone["1. Synchronized Daily Trigger"]
    T1["UTC Midnight Reset (Same Global Puzzle #N)"]
    T2["Friend Shares Spoiler-Free Emoji Grid"]
  end

  subgraph PlayZone["2. Zero-Friction Core Action"]
    A1["Instant SSR Shell (96–168ms LCP, 0 CLS)"]
    A2["19,089 Hollywood + Bollywood Films (<50ms Search + Posters)"]
    A3["10-Guess 8-Attribute Deduction + Optional Hints"]
  end

  subgraph RewardZone["3. Multi-Layered Variable Reward"]
    R1["+10 Coins Earned Atomically"]
    R2["Precision Score (Hint-First Tie-Breaker)"]
    R3["🔥 Fire Streak + 30–365d Milestone Badges"]
  end

  subgraph GrowthZone["4. Retention & Zero-CAC Growth"]
    G1["One-Click Emoji Grid -> WhatsApp / Slack / X"]
    G2["70-Coin Calendar Unlock Rescues Missed Days"]
  end

  T1 --> A1
  T2 --> A1
  A1 --> A2 --> A3
  A3 --> R1
  A3 --> R2
  A3 --> R3
  R1 --> G2
  R2 --> G1
  R3 --> G2
  G1 -.->|"Organic K-Factor (Zero Ad Spend)"| T2
  G2 -.->|"Prevents Churn Cliff & Restores Habit"| T1
```

---

## 1. The Scarcity Paradox: Why One Movie a Day Sustains Users Longer

Unlimited-play games maximize **Session Length (Day 1)** at the expense of **Multi-Month Retention (Day 30+)**. Restricting Frames to one puzzle per UTC date reverses that curve by preventing dopamine saturation and synchronizing social conversation.

```mermaid
flowchart LR
  subgraph BadLoop["Unlimited Archive Mode (Binge -> Burnout)"]
    U1["Day 1: User Plays 15 Movies Back-to-Back"] --> U2["Decision Fatigue (Which Puzzle Next?)"]
    U2 --> U3["Hedonic Adaptation (Win Dopamine Drops)"]
    U3 --> U4["No Shared Friends Context"]
    U4 --> U5["Permanent Churn by Day 4"]
  end

  subgraph GoodLoop["Frames Strict Daily Mode (Scarcity -> Habit)"]
    D1["Single Deterministic Global Puzzle #N"] --> D2["Zero Decision Fatigue (Play in 2–4 Mins)"]
    D2 --> D3["Abrupt End at Peak Engagement"]
    D3 --> D4["Zeigarnik Open Loop ('Wait for Tomorrow')"]
    D4 --> D5["Synchronized Watercooler Debate With Friends"]
    D5 --> D1
  end
```

| Product Dimension | Unlimited Archive Mode | Strict Daily-Only Mode (Frames) | Behavioral & Business Effect |
| :--- | :--- | :--- | :--- |
| **Session End State** | Fatigue / boredom ("I played 15 movies and got tired") | Intentional cliffhanger ("Done in 3 mins — see you tomorrow") | Preserves **marginal utility** across months instead of days |
| **Decision Load** | High ("Which pack / era / puzzle should I click?") | Zero (Everyone plays deterministic `Puzzle #N`) | Eliminates pre-play paralysis (Hick's Law) |
| **Social Context** | Fragmented across puzzles | **Synchronized** (Global collective solves the same film) | Turns solo deduction into daily social currency |
| **Anticipation** | None (Infinite supply removes urgency) | Built-in UTC reset countdown (`FOMO`) | Drives organic daily return spikes without paid ads |

---

## 2. Fogg Behavior Model (`B = M × A × P`) & Nir Eyal's Hook Cycle

In BJ Fogg's formula, a daily habit only triggers when **Motivation (`M`)**, **Ability (`A`)**, and a **Prompt (`P`)** converge at once. Nir Eyal's **Hook Model** turns that single action into a self-reinforcing loop.

```mermaid
flowchart TD
  subgraph FoggInputs["Fogg Convergence: Behavior = Motivation x Ability x Prompt"]
    M["MOTIVATION (M): Bollywood + Hollywood Fandom, Leaderboard Rank, 🔥 Streak"]
    A["ABILITY (A): 168ms LCP, Client LRU Cache, <50ms Bigram Search, Poster Thumbnails"]
    P["PROMPT (P): Friend Emoji Grid, Calendar Gap, Midnight UTC Habit"]
  end

  FoggInputs --> Action["ACTION: Press '/' -> Pick Poster Result -> Submit Guess"]

  subgraph HookCycle["Nir Eyal Continuous Habit Loop"]
    Action --> VarReward["VARIABLE REWARD"]
    VarReward --> Hunt["Hunt: Narrow Year / Genres / Cast / Box Office"]
    VarReward --> Tribe["Tribe: Share Spoiler-Free Grid + Climb Rank"]
    VarReward --> Self["Self: Fill Calendar Green Tile + Earn +10 Coins"]
    Hunt --> Investment["INVESTMENT: OAuth Sign-In Stores Streak, Coins & 30–365d Badges"]
    Tribe --> Investment
    Self --> Investment
    Investment -->|"Increases Switching Cost & Tomorrow's Urgency"| InternalTrigger["INTERNAL TRIGGER: Morning / Commute Ritual to Protect Streak"]
  end

  InternalTrigger --> Action
```

### Why Multicultural Coverage + Speed Are Behavioral Features, Not Just Tech Specs
- **Eliminating Broken Promises:** If a South Asian cinephile searches `"Dangal"` or `"3 Idiots"` and hits `"Not Found"`, Motivation (`M`) collapses into frustration churn. Seeding **19,089 Hollywood, Bollywood, and World Cinema records** with genre posters turns niche exclusion into instant delight.
- **Protecting Fragile `Ability`:** Typing lag above `150ms` breaks cognitive flow during quick mobile sessions. Pairing PostgreSQL `pg_trgm` + in-memory bigram lookup (`<3ms`) with client LRU caching keeps responsiveness effortless.

---

## 3. Loss Aversion, Habit Collapse & The `7:1` Economy State Machine

Kahneman & Tversky showed that losing a valued asset hurts **~2x as much** as gaining the equivalent reward. However, unforgiving streaks trigger the **"what-the-hell effect"** — one sick day or flight wipes a 30-day streak to zero and causes the user to abandon the product entirely.

Modeled after **Duolingo Streak Freezes** and **LeetCode Time Travel Tickets**, Frames balances strict scarcity with **controlled forgiveness (`+10` win faucet vs. `-70` missed-day sink)**:

```mermaid
stateDiagram-v2
  state "Active Daily Streak (Fire Lit)" as ActiveStreak
  state "Solved Today (+10 Coins & Score)" as SolvedToday
  state "Missed Past Day (Calendar Gap)" as MissedDay
  state "Spend 70 Coins on Calendar" as CoinUnlock
  state "Unlocked Past Day (Playable)" as UnlockedDay
  state "Streak & Month Badge Restored" as Restored
  state "Coins < 70: Streak Broken Risk" as BrokenRisk
  state "Earn +70 Coins via 7 Daily Wins" as RebuildCoins

  ActiveStreak --> SolvedToday: Solve today's puzzle
  SolvedToday --> ActiveStreak: Next UTC day (+10 coins banked)
  ActiveStreak --> MissedDay: Life intervenes (day missed)

  MissedDay --> CoinUnlock: User has >= 70 coins
  CoinUnlock --> UnlockedDay: Atomic -70 coin debit
  UnlockedDay --> Restored: Solve unlocked film (continuity saved)
  Restored --> ActiveStreak: Habit retained (zero churn cliff)

  MissedDay --> BrokenRisk: Insufficient coins (< 70)
  BrokenRisk --> RebuildCoins: Play 7 future daily puzzles
  RebuildCoins --> CoinUnlock: Safety buffer earned again
```

### Why the `7:1` Earn-to-Unlock Ratio Matters
- **Prevents Economy Inflation:** Recovering **1 missed day** requires **7 successful daily solves** (`COINS_PER_WIN = 10`, `MISSED_DAY_UNLOCK_COST = 70` in [`scoring.ts`](./packages/shared/src/scoring.ts)). Daily discipline stays 7x cheaper than catching up late.
- **Preserves Prestige of Monthly Badges:** Reaching Day 25 of a perfect month without risking catastrophic collapse over a single busy Tuesday keeps `Monthly Perfection` badges scarce yet humane.
- **ACID Integrity:** PostgreSQL `$transaction` debits (`where: { coins: { gte: 70 } }`) and `@@unique([userId, puzzleDate])` prevent race-condition exploits ([`gamificationService.ts`](./apps/api/src/services/gamificationService.ts)).

---

## 4. Algorithmic Competition: Hint-First Precision Scoring

Counting wins alone causes flat leaderboard ties. Frames introduces a **strategic risk-reward dilemma** in [`computePuzzleScore`](./packages/shared/src/scoring.ts) (`-75` per extra guess, `-160` per hint, `+10 * min(streak, 30)` bonus) and sorts Leaderboard ties by **`avgHintsUsed ASC` -> `avgGuesses ASC` -> `maxStreak DESC`**:

```mermaid
flowchart TD
  State["Late-Game Pressure: Guess #8 of 10 (Secret Film Still Unclear)"] --> Choice{"Spend a Progressive Hint?"}

  Choice -->|"No Hints (Purist Strategy)"| RiskHigh["Risk Losing Today's Game"]
  RiskHigh -->|"Guessed Correctly"| WinHigh["Maximum Score + Avg Hints = 0.00 -> Wins Leaderboard Tie-Breakers"]
  RiskHigh -->|"Run Out of Guesses"| LoseZero["0 Coins + Streak Lost"]

  Choice -->|"Reveal Hint (-160 pts, +1 Avg Hint)"| SafeSolve["Unlock Clue (Era / Director / Cast)"]
  SafeSolve --> WinSafe["High Solve Certainty -> Bank +10 Coins & Preserve 🔥 Streak"]
  WinSafe --> TradeOff["Lower Score & Higher Avg Hints (Ranks Below 0-Hint Ties)"]
```

---

## 5. Organic Growth: Zero-CAC Viral Loop & Conversion Funnel

Inspired by how **The New York Times** scaled *Wordle* from millions of casual daily players into record Games & All-Access subscriptions with near-zero paid CAC, Frames treats **spoiler-free output** and **delayed account gates** as growth multipliers:

```mermaid
sequenceDiagram
  autonumber
  actor A as Player A (Guest)
  participant Web as Frames Web App
  actor B as Friend B (Group Chat)
  participant DB as PostgreSQL Accounts & Ranks

  A->>Web: Opens URL -> Plays Immediately (Zero Signup Friction)
  A->>Web: Solves Puzzle #104 in 3/10
  Web-->>A: Offers "+10 Coins Ready" + "Share Result"

  A->>B: Pastes Spoiler-Free Grid ("Frames #104 — 3/10 🟩🟨⬜")
  Note over B: Zero Title Spoiled -> Triggers High Curiosity + FOMO

  B->>Web: Searches Frames -> Plays Exact Same Puzzle #104 (Zero CAC)
  B->>Web: Wins -> Wants to Bank +10 Coins & Beat Player A's Score
  B->>DB: 1-Click Google/GitHub Sign-In -> Persists 🔥 Streak, Coins & Rank
```

### North-Star Product & Business KPIs

| Funnel Stage | Key Product Metric | Implemented Lever in Frames |
| :--- | :--- | :--- |
| **Activation** | % of first-time visitors submitting `>= 1` guess | `<170ms` SSR LCP, instant `/` search focus, zero mandatory signup wall |
| **Auth Conversion** | % of solved guests linking Google / GitHub | Post-win value reveal (`+10 coins`, badges, Leaderboard rank) |
| **Habit Stickiness** | `DAU / MAU` ratio (Daily game benchmark `>30%`) | 1 shared film/day, 🔥 streak visibility, monthly calendar heatmap |
| **Churn Recovery** | D30 retention after first missed day | `70`-coin calendar unlock rescues broken streaks |
| **Viral Growth** | `K-factor` (invites per sharer × conversion) | One-click spoiler-free emoji grid + synchronized global puzzle |

### Business Optionality Without Eroding User Trust
- **What Never Changes (Trust Guardrails):** No ads between guesses, no paywalling today's film, and no selling cash hints or scores that break Leaderboard fairness.
- **Viable Monetization Levers:** Ecosystem bundle retention (anchoring daily traffic across broader cinema reviews/watchlists like NYT All-Access), curated studio *"Opening Weekend Spotlight"* themes, and non-competitive cosmetic profile flair bought via earned coins.

---

## 6. How Systems Engineering Directly Protects Product Retention

Every architectural choice in Frames directly removes friction inside Fogg's behavioral chain:

```mermaid
flowchart LR
  subgraph Engineering["Systems Engineering Implementation"]
    E1["Next.js SSR + Dynamic Lazy Chunks (LCP 96–168ms, CLS 0)"]
    E2["Bigram Inverted Index + Client LRU Cache (<50ms, >=70% Fewer Calls)"]
    E3["19,089 Hollywood + Bollywood Catalog + SVG Posters"]
    E4["PostgreSQL ACID $transaction + Secret-Safe API Validation"]
  end

  subgraph Outcomes["Product & Business Outcomes"]
    O1["Zero Mobile Bounce During Micro-Breaks"]
    O2["Smooth Search Flow (Zero Typing Stutter)"]
    O3["High South Asian & Global Activation"]
    O4["Cheat-Proof Leaderboard & Coin Economy Trust"]
  end

  E1 --> O1
  E2 --> O2
  E3 --> O3
  E4 --> O4
```
