// Pure stats for the model track record page. Every number shown on the page
// is computed here from stored predictions, so all of it is unit-testable.
import { calibrationBuckets, CalibrationBucket } from '@/lib/modelBacktest'
import { brierScore, ForecastOutcome } from '@/utils/brierScore'
import { DateTime } from 'luxon'

// One settled game with the prediction the model made before puck drop.
// Stored on the home team, so probabilities are from the home side.
export interface TrackRecordGame {
  gameId: number
  // NHL schedule day (YYYY-MM-DD)
  scheduleDate: string
  homeTeam: string
  awayTeam: string
  homeWinProbability: number
  // Probability before situational factors (e.g. back-to-back); absent on v1
  baseHomeWinProbability?: number
  predictedHomeWin: boolean
  homeWon: boolean
  homeScore: number
  awayScore: number
  modelVersion: string
}

export interface RecordSummary {
  games: number
  correct: number
  // null when there are no games
  accuracy: number | null
  brier: number | null
  logLoss: number | null
  // Average probability the model gave its own pick
  avgConfidence: number | null
}

export interface WindowRecord {
  label: string
  // null means the whole season
  days: number | null
  summary: RecordSummary
}

export type ConfidenceTier = 'Toss-up' | 'Lean' | 'Strong'

export interface TierRecord {
  tier: ConfidenceTier
  range: [number, number]
  summary: RecordSummary
}

export interface VersionRecord {
  version: string
  firstDate: string
  lastDate: string
  summary: RecordSummary
}

export interface MonthRecord {
  // YYYY-MM
  month: string
  summary: RecordSummary
}

export interface CumulativePoint {
  date: string
  games: number
  accuracy: number
  brier: number
}

export interface Streak {
  kind: 'correct' | 'wrong'
  length: number
}

export interface StreakRecord {
  current: Streak | null
  longestCorrect: number
  longestWrong: number
}

export interface MarginRecord {
  label: string
  summary: RecordSummary
}

// Measures the situational factors (e.g. back-to-back) on the games they
// changed: did the adjusted probability beat the pre-factor one?
export interface FactorImpact {
  games: number
  adjusted: RecordSummary
  base: RecordSummary
}

export interface Miss {
  gameId: number
  scheduleDate: string
  pickedTeam: string
  winner: string
  loser: string
  pickProbability: number
  winnerScore: number
  loserScore: number
}

export interface TeamRecord {
  triCode: string
  summary: RecordSummary
}

export interface Baselines {
  // Share of games the home team won, which is also the accuracy of
  // always picking the home team
  homeWinRate: number | null
  // Always forecasting 50% scores exactly this Brier
  coinFlipBrier: number
}

export interface TrackRecord {
  overall: RecordSummary
  // 1 − brier / coin-flip brier; above 0 means better than guessing 50%
  brierSkill: number | null
  baselines: Baselines
  windows: WindowRecord[]
  tiers: TierRecord[]
  calibration: CalibrationBucket[]
  versions: VersionRecord[]
  months: MonthRecord[]
  cumulative: CumulativePoint[]
  streaks: StreakRecord
  sides: { pickedHome: RecordSummary; pickedAway: RecordSummary }
  margins: MarginRecord[]
  factorImpact: FactorImpact | null
  biggestMisses: Miss[]
  teams: TeamRecord[]
}

export const COIN_FLIP_BRIER = 0.25

// Same cut-offs as the matchup modal's getConfidenceTier
export const TIERS: { tier: ConfidenceTier; range: [number, number] }[] = [
  { tier: 'Toss-up', range: [0.5, 0.6] },
  { tier: 'Lean', range: [0.6, 0.7] },
  { tier: 'Strong', range: [0.7, 1] },
]

export const WINDOWS: { label: string; days: number | null }[] = [
  { label: 'Last 7 days', days: 7 },
  { label: 'Last 30 days', days: 30 },
  { label: 'Season', days: null },
]

const MISSES_SHOWN = 5

// Log loss is undefined at 0 and 1; clamp so one certain miss stays finite
const LOG_LOSS_EPSILON = 1e-15

export function pickProbability(game: TrackRecordGame): number {
  return game.predictedHomeWin
    ? game.homeWinProbability
    : 1 - game.homeWinProbability
}

export function isCorrect(game: TrackRecordGame): boolean {
  return game.predictedHomeWin === game.homeWon
}

export function tierFor(probability: number): ConfidenceTier {
  if (probability < 0.6) return 'Toss-up'
  if (probability < 0.7) return 'Lean'
  return 'Strong'
}

function forecast(game: TrackRecordGame): ForecastOutcome {
  return { probability: game.homeWinProbability, occurred: game.homeWon }
}

function logLoss(forecasts: ForecastOutcome[]): number | null {
  if (forecasts.length === 0) return null
  const total = forecasts.reduce((sum, { probability, occurred }) => {
    const p = Math.min(
      1 - LOG_LOSS_EPSILON,
      Math.max(LOG_LOSS_EPSILON, occurred ? probability : 1 - probability)
    )
    return sum - Math.log(p)
  }, 0)
  return total / forecasts.length
}

export function summarize(games: TrackRecordGame[]): RecordSummary {
  if (games.length === 0) {
    return {
      games: 0,
      correct: 0,
      accuracy: null,
      brier: null,
      logLoss: null,
      avgConfidence: null,
    }
  }
  const correct = games.filter(isCorrect).length
  const forecasts = games.map(forecast)
  return {
    games: games.length,
    correct,
    accuracy: correct / games.length,
    brier: brierScore(forecasts),
    logLoss: logLoss(forecasts),
    avgConfidence:
      games.reduce((sum, g) => sum + pickProbability(g), 0) / games.length,
  }
}

// Oldest first; gameId breaks ties so the order is stable within a day
function chronological(games: TrackRecordGame[]): TrackRecordGame[] {
  return [...games].sort(
    (a, b) =>
      a.scheduleDate.localeCompare(b.scheduleDate) || a.gameId - b.gameId
  )
}

function groupBy<K>(
  games: TrackRecordGame[],
  key: (g: TrackRecordGame) => K
): Map<K, TrackRecordGame[]> {
  const groups = new Map<K, TrackRecordGame[]>()
  for (const g of games) {
    const k = key(g)
    groups.set(k, [...(groups.get(k) ?? []), g])
  }
  return groups
}

// Window of `days` schedule days ending on asOf, inclusive
export function buildWindows(
  games: TrackRecordGame[],
  asOf: string
): WindowRecord[] {
  const end = DateTime.fromISO(asOf, { zone: 'utc' })
  return WINDOWS.map(({ label, days }) => {
    if (days === null) return { label, days, summary: summarize(games) }
    const start = end.minus({ days: days - 1 }).toISODate()!
    const inWindow = games.filter(
      (g) => g.scheduleDate >= start && g.scheduleDate <= asOf
    )
    return { label, days, summary: summarize(inWindow) }
  })
}

export function buildTiers(games: TrackRecordGame[]): TierRecord[] {
  return TIERS.map(({ tier, range }) => ({
    tier,
    range,
    summary: summarize(
      games.filter((g) => tierFor(pickProbability(g)) === tier)
    ),
  }))
}

export function buildVersions(games: TrackRecordGame[]): VersionRecord[] {
  return [...groupBy(chronological(games), (g) => g.modelVersion)].map(
    ([version, inVersion]) => ({
      version,
      firstDate: inVersion[0].scheduleDate,
      lastDate: inVersion[inVersion.length - 1].scheduleDate,
      summary: summarize(inVersion),
    })
  )
}

export function buildMonths(games: TrackRecordGame[]): MonthRecord[] {
  return [
    ...groupBy(chronological(games), (g) => g.scheduleDate.slice(0, 7)),
  ].map(([month, inMonth]) => ({ month, summary: summarize(inMonth) }))
}

// Season-to-date accuracy and Brier at the end of each game day
export function buildCumulative(games: TrackRecordGame[]): CumulativePoint[] {
  const points: CumulativePoint[] = []
  let count = 0
  let correct = 0
  let squaredError = 0
  for (const [date, onDay] of groupBy(
    chronological(games),
    (g) => g.scheduleDate
  )) {
    for (const g of onDay) {
      count += 1
      correct += isCorrect(g) ? 1 : 0
      squaredError += (g.homeWinProbability - (g.homeWon ? 1 : 0)) ** 2
    }
    points.push({
      date,
      games: count,
      accuracy: correct / count,
      brier: squaredError / count,
    })
  }
  return points
}

export function buildStreaks(games: TrackRecordGame[]): StreakRecord {
  let kind: Streak['kind'] | null = null
  let length = 0
  let longestCorrect = 0
  let longestWrong = 0
  for (const g of chronological(games)) {
    const next: Streak['kind'] = isCorrect(g) ? 'correct' : 'wrong'
    length = next === kind ? length + 1 : 1
    kind = next
    if (kind === 'correct') longestCorrect = Math.max(longestCorrect, length)
    else longestWrong = Math.max(longestWrong, length)
  }
  return {
    current: kind === null ? null : { kind, length },
    longestCorrect,
    longestWrong,
  }
}

export function buildMargins(games: TrackRecordGame[]): MarginRecord[] {
  const margin = (g: TrackRecordGame) => Math.abs(g.homeScore - g.awayScore)
  return [
    {
      label: '1 goal',
      summary: summarize(games.filter((g) => margin(g) === 1)),
    },
    {
      label: '2 goals',
      summary: summarize(games.filter((g) => margin(g) === 2)),
    },
    {
      label: '3+ goals',
      summary: summarize(games.filter((g) => margin(g) >= 3)),
    },
  ]
}

export function buildFactorImpact(
  games: TrackRecordGame[]
): FactorImpact | null {
  const changed = games.filter(
    (g) =>
      g.baseHomeWinProbability !== undefined &&
      g.baseHomeWinProbability !== g.homeWinProbability
  )
  if (changed.length === 0) return null

  // The same games as the model would have called them without factors
  const asBase = changed.map((g) => ({
    ...g,
    homeWinProbability: g.baseHomeWinProbability!,
    predictedHomeWin: g.baseHomeWinProbability! >= 0.5,
  }))
  return {
    games: changed.length,
    adjusted: summarize(changed),
    base: summarize(asBase),
  }
}

export function buildBiggestMisses(
  games: TrackRecordGame[],
  limit = MISSES_SHOWN
): Miss[] {
  return games
    .filter((g) => !isCorrect(g))
    .sort(
      (a, b) =>
        pickProbability(b) - pickProbability(a) ||
        b.scheduleDate.localeCompare(a.scheduleDate)
    )
    .slice(0, limit)
    .map((g) => ({
      gameId: g.gameId,
      scheduleDate: g.scheduleDate,
      pickedTeam: g.predictedHomeWin ? g.homeTeam : g.awayTeam,
      winner: g.homeWon ? g.homeTeam : g.awayTeam,
      loser: g.homeWon ? g.awayTeam : g.homeTeam,
      pickProbability: pickProbability(g),
      winnerScore: Math.max(g.homeScore, g.awayScore),
      loserScore: Math.min(g.homeScore, g.awayScore),
    }))
}

// Each game counts once for both teams in it
export function buildTeams(games: TrackRecordGame[]): TeamRecord[] {
  const byTeam = new Map<string, TrackRecordGame[]>()
  for (const g of games) {
    for (const team of [g.homeTeam, g.awayTeam]) {
      byTeam.set(team, [...(byTeam.get(team) ?? []), g])
    }
  }
  return [...byTeam]
    .map(([triCode, teamGames]) => ({ triCode, summary: summarize(teamGames) }))
    .sort(
      (a, b) =>
        b.summary.accuracy! - a.summary.accuracy! ||
        b.summary.games - a.summary.games ||
        a.triCode.localeCompare(b.triCode)
    )
}

export function buildBaselines(games: TrackRecordGame[]): Baselines {
  const homeWinRate =
    games.length > 0
      ? games.filter((g) => g.homeWon).length / games.length
      : null
  return { homeWinRate, coinFlipBrier: COIN_FLIP_BRIER }
}

export function buildTrackRecord(
  games: TrackRecordGame[],
  asOf: string
): TrackRecord {
  const overall = summarize(games)
  return {
    overall,
    brierSkill:
      overall.brier === null ? null : 1 - overall.brier / COIN_FLIP_BRIER,
    baselines: buildBaselines(games),
    windows: buildWindows(games, asOf),
    tiers: buildTiers(games),
    calibration: calibrationBuckets(games.map(forecast)),
    versions: buildVersions(games),
    months: buildMonths(games),
    cumulative: buildCumulative(games),
    streaks: buildStreaks(games),
    sides: {
      pickedHome: summarize(games.filter((g) => g.predictedHomeWin)),
      pickedAway: summarize(games.filter((g) => !g.predictedHomeWin)),
    },
    margins: buildMargins(games),
    factorImpact: buildFactorImpact(games),
    biggestMisses: buildBiggestMisses(games),
    teams: buildTeams(games),
  }
}
