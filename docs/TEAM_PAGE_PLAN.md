# Team Page Redesign Plan

Status: **phase 1 built (2026-12-17); phase 2 next.**

Phase 1 notes:
- Only `Card` and `GapChip` moved to `src/components/ui/`. `StatTile` stayed
  in `TrackRecord/Sections.tsx`, because the team page doesn't use it.
- `TeamGame` has no `opponentEloBefore` yet. It's added in phase 2, where the
  splits need it.
- Section 3 is built from the league's cached track-record games, filtered
  to the team. Accuracy, Brier and tiers come out the same from either side.
- Mobile was checked at 320px, narrower than the 390px in the criteria. The
  game log folds the date under the opponent and hides the Elo change there.

The team page (`src/app/historical/[team]/page.tsx`) currently shows a logo, a
"Last 10 Games" table and an 82-game Elo line chart. This plan replaces it with
a full team profile: season-level stats, our prediction history for the team,
and NHL context. Single-game detail stays in the matchup modal.

## Data findings (checked against the database and NHL API, 2026-12-17)

| Source | What's there |
|---|---|
| Team document (`teams` collection) | Every game for 2023–24, 2024–25, 2025–26 (82 each) and the current season: pre-game Elo, stored prediction, result, score, Elo change. Plus `eloResets` (8 for WSH). |
| `src/lib/trackRecord.ts` | Pure stats behind `/model`: summaries, Brier, tiers, streaks, misses. Home-perspective (`TrackRecordGame`). |
| `TrackRecord/Sections.tsx` | `Card` (exported), `StatTile` (not exported), calibration and trend charts. |
| `GET /v1/standings/now` | Already fetched and cached (`src/data/standings.ts`). Has W-L-OTL, points, league/conference/division position, home/road/L10 splits, `streakCode`/`streakCount`. |
| `GET /v1/club-stats/{abbrev}/now` | Skaters (goals, assists, points, +/-, TOI) and goalies (GP, W-L-OTL, GAA, SV%, shutouts). |
| `GET /v1/club-schedule-season/{abbrev}/now` | Full season schedule, including future games (`gameState: FUT`). |
| `userpicks` | 3 documents. Too few for community-pick stats; left out. |

### Constraint: only the current season has real predictions

Stored home win probability per season (all teams, home games):

| Season | Spread of stored predictions |
|---|---|
| 2023–24 | 0.536 for every game (seeded with all teams at 1500) |
| 2024–25 | 0.536 for every game |
| 2025–26 | 0.351–0.648, SD 0.008 (effectively flat; see `MODEL_CHANGELOG.md`) |
| 2026–27 | 0.225–0.793, SD ~0.1 (real, published before puck drop) |

Pre-game Elo, results and scores **are** real for every season. Anything
built on "our prediction" is therefore limited to the current season unless
decision D1 below says otherwise.

### Constraint: reset dates are not season boundaries

`eloResets` dates are when scripts ran (all 2026), and two are model rebuilds
(`rebuild-v2`, `rebuild-v3`). Season boundaries on charts come from each
season's `startElo` and first game, not from `eloResets`.

## Decisions (agreed 2026-12-17)

- **D1. Past-season predictions:** prediction sections (3, 4, the pick
  column in 5, accuracy in 6–8) cover the **current season only** for now;
  past seasons show Elo and results. A retrospective Elo-implied probability
  can be revisited later.
- **D2. Small samples** (revised 2026-12-18): figures show from the first
  game, next to their count (e.g. 0% above "0 of 4 right"), so the count is the
  context. "—" means no games at all. The section 3 running-accuracy line
  still starts at game 5, where a single game no longer swings it between
  0% and 100%.
- **D3. Season switcher:** sections 2 and 5 get a season switcher (4
  seasons). Other sections are current season only, except section 8.

## Route

- New route `src/app/teams/[team]/page.tsx`; delete `src/app/historical/[team]`.
- `next.config.ts`: permanent redirect `/historical/:team` → `/teams/:team`.
  Keep the existing `/historical` → `/` redirect.
- `teamPagePath()` in `src/utils/team.ts` returns `/teams/${abbrev}`; every
  link already goes through it.
- Unknown abbreviation → `notFound()` (today it renders an empty page).

## Architecture

- **Data:** `src/data/teamProfile.ts` loads one team document (all seasons,
  `.lean()`), opponents' pre-game Elo for those games, latest Elo ranks and
  standings. Returns plain values only, which removes the current
  "Only plain objects can be passed to Client Components" warnings.
- **Calculations:** `src/lib/teamProfile.ts`, pure functions in the same
  style as `lib/trackRecord.ts`, working on a team-perspective game type:

  ```ts
  interface TeamGame {
    gameId: number
    season: number
    scheduleDate: string            // YYYY-MM-DD
    opponent: string
    isHome: boolean
    eloBefore: number
    opponentEloBefore: number | null // null if the opponent doc lacks the game
    eloAfter: number | null          // null until settled
    eloChange: number | null
    won: boolean | null
    goalsFor: number | null
    goalsAgainst: number | null
    winProbability: number | null    // this team's side; null if not predicted
    predictedWin: boolean | null
    modelVersion: string | null
  }
  ```

  A team-perspective type avoids flipping home probabilities in every
  function. Where a `trackRecord` helper fits (Brier, tiers), convert and reuse
  it rather than copying it.
- **UI:** server components for every section. Client components only for
  charts (recharts, as today) and toggles (season switcher, home/away filter).
- **Shared design pieces:** move `Card` and `StatTile` from
  `TrackRecord/Sections.tsx` to `src/components/ui/` and use them on both
  pages. Move `GapChip` out of `PredictionsSidebar.server.tsx` into
  `src/components/ui/` for the header.
- **Tests:** unit tests for `lib/teamProfile.ts` against a small fixture, in
  the same style as `tests/trackRecord.test.ts`.

## Layout

Desktop (`lg`): header full width, then a 3-column card grid. Mobile: one
column in the order listed below.

```
┌───────────────────────────────────────────────────────────────┐
│ [logo] Washington Capitals                         1539       │
│        8th by Elo ▲14 · 22nd in NHL · 36 pts       Elo        │
│        15-14-6 · 4th Metro · L2 · +18 Elo last 10             │
├──────────────────────────────────────┬────────────────────────┤
│ 2. Elo through the season  [season▾] │ 3. How we've called    │
│    (chart, W/L markers, 1500 line)   │    them                │
├──────────────────────────────────────┼────────────────────────┤
│ 4. Model vs reality                  │ 9. Upcoming games      │
├──────────────────────────────────────┴────────────────────────┤
│ 5. Prediction history (game log)  [season▾] [All|Home|Away]   │
├──────────────────────┬─────────────────────┬──────────────────┤
│ 6. Splits            │ 7. Standout games   │ 10. Player       │
│                      │                     │     leaders      │
├──────────────────────┴─────────────────────┴──────────────────┤
│ 8. Season by season                                           │
└───────────────────────────────────────────────────────────────┘
```

Visual rules: team colour (`TEAM_COLORS`) for accents only (header wash,
chart line, active toggle). The Elo number is the largest text on the page.
Secondary context is slate-400/500 at small sizes, matching the sidebar.
Separators use HeroUI `Divider`.

## Sections

### 1. Header — phase 1
- **Shows:** logo, full name, current Elo (large), Elo rank with `GapChip`,
  league position and points, official record W-L-OTL, division position,
  streak (`streakCode` + `streakCount`), Elo change over the last 10 settled
  games.
- **Sources:** `currentElo`, `getLatestEloData` (rank), `getStandings`, team
  games.
- **Calculation:** Elo change last 10 = sum of `eloChange` over the 10 most
  recent settled games.
- **Edge cases:** standings unavailable → hide standings items (same as the
  sidebar). Fewer than 10 settled games → "last N".

### 2. Elo through the season — phase 1
- **Shows:** Elo after each game, green/red markers for W/L, a dashed 1500
  line. Tooltip: date, opponent, score, Elo change. Season switcher (D3).
- **Calculation:** first point = season `startElo`, then `eloAfter` per
  settled game in date order.
- **Replaces:** `ELOHistoryGraph`.

### 3. How we've called them — phase 1
- **Shows:** our accuracy on this team's games against our league-wide
  accuracy, Brier score, record when we picked them vs picked against them,
  accuracy by confidence tier (Toss-up / Lean / Strong, `TIERS`), and a
  running-accuracy line: our cumulative accuracy on this team's games after
  each settled game, starting at game 5 (D2), with the league-wide season
  accuracy as a dashed reference line.
- **Scope:** current season (D1). Each tier shows its game count (D2).
- **Calculation:** a game is correct when `predictedWin === won`. League
  figure from `summarize()` over `getCachedTrackRecordGames` (predicted games
  only, as on `/model`). Not `getCachedAccuracyStats`: that one counts
  unpredicted games as misses, so the comparison would be unfair.

### 4. Model vs reality — phase 2
- **Shows:** expected wins (sum of `winProbability` over settled predicted
  games) against actual wins, e.g. "+3.2 wins above expectation", and a
  cumulative chart of actual minus expected over the season.
- **Scope:** current season (D1).

### 5. Prediction history — phase 1
- **Shows:** every game in the season, newest first: date, opponent (linked
  to their team page), home/away, our pick and probability, result and score,
  Elo change, ✓/✗. Filter All / Home / Away. Season switcher (D3).
- **Past seasons:** no pick column under D1(a).
- **Unsettled games:** shown with the pick and "Upcoming"/"Live", no ✓/✗.
- **Replaces:** `EloHistoryTable`.

### 6. Splits — phase 2
- **Rows:** home, away, division opponents, conference opponents,
  above-average opponents (`opponentEloBefore >= 1500`), below-average
  opponents, second night of back-to-backs (existing `markBackToBacks`),
  one-goal games.
- **Columns:** record, goal differential, our accuracy, each with its game count (D2).
- **Note:** division/conference membership comes from the team documents.

### 7. Standout games — phase 2
- **Shows:** 3 biggest upset wins (lowest `winProbability` among wins),
  3 worst losses as favourite (highest `winProbability` among losses),
  3 largest Elo swings (absolute `eloChange`).
- **Scope:** upset and favourite lists need real predictions (current season
  under D1). Elo swings work for any season.

### 8. Season by season — phase 2
- **One row per season:** start Elo, peak Elo, end Elo (or current), record
  from our data (W-L), goal differential, our accuracy (current season only
  under D1; "—" otherwise).

### 9. Upcoming games — phase 3
- **Shows:** next 5 games: date, opponent, home/away, our win probability.
- **Stored predictions** exist only for the next 3 days (nightly cron). Later
  games show a **projection** from current Elo and the active model's home
  advantage via `predictGame` (`packages/prediction-core`), labelled
  "Projected". Projections leave out situational factors such as
  back-to-backs, so they can differ from the stored prediction made later.
- **Source:** `club-schedule-season/{abbrev}/now`, cached 1 hour.

### 10. Player leaders — phase 3
- **Shows:** top 5 skaters by points (G-A-P, +/-), and goalies with 5+ GP
  (GP, W-L-OTL, SV%, GAA).
- **Source:** `club-stats/{abbrev}/now`, cached 1 hour, in
  `src/data/player.ts`. On API failure the card is hidden.

## Phases and success criteria

Each phase is done when every criterion holds.

**Phase 1: replace the page** (sections 1, 2, 3, 5, route move)
- `/teams/WSH` renders sections 1, 2, 3 and 5. `/historical/WSH` returns 308
  to `/teams/WSH`. `/teams/XXX` returns 404.
- Every team link on the site (sidebar, matchup modal, game log opponents)
  points at `/teams/...`.
- The browser console shows no errors or "plain objects" warnings on the page.
- Current-season wins from our data equal standings wins, allowing for games
  the nightly run hasn't settled yet.
- Section 3 accuracy for one team matches a hand count of its games, and the
  last point of the running-accuracy line equals that accuracy.
- `lib/teamProfile.ts` tests pass; lint and type-check pass.
- Mobile (390px) and desktop (1440px) screenshots reviewed.

**Phase 2** (sections 4, 6, 7, 8)
- Expected wins equal the sum of stored win probabilities for settled games
  (checked for one team by hand).
- Split records add up: home + away = total; above + below average = total
  (excluding games with no opponent Elo).
- Every figure shows its game count; "—" only when a bucket has no games.

**Phase 3** (sections 9, 10)
- Upcoming games match `club-schedule-season` order. Games inside the 3-day
  window show the stored probability; later ones are labelled "Projected".
- Player numbers match `club-stats` for one team.
- Both cards hide cleanly when their API call fails.

## Out of scope
- Community pick stats (3 users; revisit when there's data).
- Changing the matchup modal or `/model` page beyond moving shared `Card`,
  `StatTile` and `GapChip` components.
