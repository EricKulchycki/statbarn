// Pure stats for the team page. Every number on the page is computed here
// from plain data, so all of it is unit-testable.
import {
  buildCumulative,
  buildTiers,
  CumulativePoint,
  RecordSummary,
  summarize,
  TierRecord,
  TrackRecordGame,
} from '@/lib/trackRecord'

// Below this many games an accuracy figure is noise, so it shows as "—"
export const MIN_SAMPLE = 5

// Window for the header's recent Elo change
export const RECENT_GAMES = 10

// One game from this team's side. Fields are null until the game is settled
// or, for prediction fields, when no prediction was stored.
export interface TeamGame {
  gameId: number
  // NHL schedule day (YYYY-MM-DD)
  scheduleDate: string
  opponent: string
  isHome: boolean
  eloBefore: number
  eloAfter: number | null
  eloChange: number | null
  won: boolean | null
  goalsFor: number | null
  goalsAgainst: number | null
  // This team's win probability (each side stores its own)
  winProbability: number | null
  predictedWin: boolean | null
}

export interface TeamSeasonHistory {
  season: number
  startElo: number
  // Oldest first
  games: TeamGame[]
}

export function isSettled(game: TeamGame): boolean {
  return game.won !== null && game.eloAfter !== null
}

// null when either side is missing (unsettled or never predicted)
export function wasCalledCorrectly(game: TeamGame): boolean | null {
  if (game.won === null || game.predictedWin === null) return null
  return game.won === game.predictedWin
}

// ---- Elo through the season ----

export interface EloPoint {
  // 0 is the season's starting rating, then one point per settled game
  game: number
  scheduleDate: string | null
  elo: number
  opponent: string | null
  isHome: boolean | null
  won: boolean | null
  goalsFor: number | null
  goalsAgainst: number | null
  eloChange: number | null
}

export function buildEloJourney(history: TeamSeasonHistory): EloPoint[] {
  const start: EloPoint = {
    game: 0,
    scheduleDate: null,
    elo: history.startElo,
    opponent: null,
    isHome: null,
    won: null,
    goalsFor: null,
    goalsAgainst: null,
    eloChange: null,
  }
  const played = history.games.filter(isSettled).map((g, i) => ({
    game: i + 1,
    scheduleDate: g.scheduleDate,
    elo: g.eloAfter!,
    opponent: g.opponent,
    isHome: g.isHome,
    won: g.won,
    goalsFor: g.goalsFor,
    goalsAgainst: g.goalsAgainst,
    eloChange: g.eloChange,
  }))
  return [start, ...played]
}

export interface RecentEloChange {
  // Fewer than RECENT_GAMES early in a season
  games: number
  change: number
}

export function recentEloChange(
  games: TeamGame[],
  count = RECENT_GAMES
): RecentEloChange {
  const recent = games.filter(isSettled).slice(-count)
  return {
    games: recent.length,
    change: recent.reduce((sum, g) => sum + (g.eloChange ?? 0), 0),
  }
}

// ---- Elo rank ----

// 1-based rank by current Elo, matching the home page's power rankings
// (Arizona's retired franchise is excluded)
export function eloRank(
  elos: { abbrev: string; elo: number }[],
  abbrev: string
): number | null {
  const ranked = elos
    .filter((e) => e.abbrev !== 'ARI')
    .sort((a, b) => b.elo - a.elo)
  const index = ranked.findIndex((e) => e.abbrev === abbrev)
  return index === -1 ? null : index + 1
}

// ---- How we've called them ----

export interface TeamCallRecord {
  overall: RecordSummary
  // Every settled prediction this season, for comparison
  league: RecordSummary
  // Games where we picked this team to win, and where we picked against them
  pickedFor: RecordSummary
  pickedAgainst: RecordSummary
  tiers: TierRecord[]
  // Running accuracy after each game, from game MIN_SAMPLE onward
  running: CumulativePoint[]
}

function involves(game: TrackRecordGame, abbrev: string): boolean {
  return game.homeTeam === abbrev || game.awayTeam === abbrev
}

function pickedTeam(game: TrackRecordGame, abbrev: string): boolean {
  return game.homeTeam === abbrev
    ? game.predictedHomeWin
    : !game.predictedHomeWin
}

// Accuracy, Brier and tiers don't depend on which side a game is scored
// from, so the league's home-side games can be used as they are
export function buildTeamCallRecord(
  leagueGames: TrackRecordGame[],
  abbrev: string
): TeamCallRecord {
  const games = leagueGames.filter((g) => involves(g, abbrev))
  return {
    overall: summarize(games),
    league: summarize(leagueGames),
    pickedFor: summarize(games.filter((g) => pickedTeam(g, abbrev))),
    pickedAgainst: summarize(games.filter((g) => !pickedTeam(g, abbrev))),
    tiers: buildTiers(games),
    running: buildCumulative(games).filter((p) => p.games >= MIN_SAMPLE),
  }
}

// Accuracy only once there are enough games to mean something
export function sampledAccuracy(summary: RecordSummary): number | null {
  return summary.games >= MIN_SAMPLE ? summary.accuracy : null
}
