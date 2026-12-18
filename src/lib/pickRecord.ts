import { DateTime } from 'luxon'

// "You vs the model" for the pick'em sidebar. Pure, so the server action
// stays a thin loader and every number here is unit-tested.

export interface RecordedPick {
  gameId: number
  gameDate: Date
  season: number
  pickedTeam: string
  homeTeam: string
  awayTeam: string
  isCorrect?: boolean
  actualWinner?: string
}

export interface WinLoss {
  wins: number
  losses: number
}

export type RecordScope = 'week' | 'month' | 'season'

export interface ScopeRecord {
  you: WinLoss
  model: WinLoss
  // Your record in games where you picked the other team from the model
  against: WinLoss
}

export interface WeekAccuracy {
  // Monday the week starts, ISO date (Eastern)
  weekStart: string
  games: number
  you: number | null
  model: number | null
}

export interface TeamRecord extends WinLoss {
  team: string
}

export interface PickRecord {
  scopes: Record<RecordScope, ScopeRecord>
  weeks: WeekAccuracy[]
  bestTeams: TeamRecord[]
  toughestTeams: TeamRecord[]
}

// NHL schedule dates are Eastern
const ZONE = 'America/New_York'
const SCOPE_DAYS: Record<Exclude<RecordScope, 'season'>, number> = {
  week: 7,
  month: 30,
}
export const WEEKS_SHOWN = 4
// Fewer games than this says nothing about a team
export const MIN_TEAM_GAMES = 3
const TEAMS_SHOWN = 2

interface Comparable {
  pick: RecordedPick
  youRight: boolean
  modelRight: boolean
  withModel: boolean
}

const empty = (): WinLoss => ({ wins: 0, losses: 0 })
const add = (record: WinLoss, won: boolean) =>
  won ? record.wins++ : record.losses++

export function winRate(record: WinLoss): number | null {
  const games = record.wins + record.losses
  return games === 0 ? null : record.wins / games
}

function summarizeScope(games: Comparable[]): ScopeRecord {
  const scope: ScopeRecord = { you: empty(), model: empty(), against: empty() }
  for (const g of games) {
    add(scope.you, g.youRight)
    add(scope.model, g.modelRight)
    if (!g.withModel) add(scope.against, g.youRight)
  }
  return scope
}

function teamRecords(picks: RecordedPick[]): TeamRecord[] {
  const byTeam = new Map<string, TeamRecord>()
  for (const pick of picks) {
    for (const team of [pick.homeTeam, pick.awayTeam]) {
      const record = byTeam.get(team) ?? { team, wins: 0, losses: 0 }
      add(record, pick.isCorrect === true)
      byTeam.set(team, record)
    }
  }
  return [...byTeam.values()].filter((r) => r.wins + r.losses >= MIN_TEAM_GAMES)
}

/**
 * modelPicks: the model's final pick per game (its stored prediction).
 * Only scored picks from `season` with a model pick are compared, so "you"
 * and "model" always cover the same games.
 */
export function buildPickRecord(
  picks: RecordedPick[],
  modelPicks: Map<number, string>,
  season: number,
  now: DateTime
): PickRecord {
  const scored = picks.filter(
    (p) =>
      p.season === season &&
      (p.isCorrect === true || p.isCorrect === false) &&
      p.actualWinner
  )

  const comparable: Comparable[] = scored.flatMap((pick) => {
    const modelPick = modelPicks.get(pick.gameId)
    if (!modelPick) return []
    return [
      {
        pick,
        youRight: pick.isCorrect === true,
        modelRight: modelPick === pick.actualWinner,
        withModel: modelPick === pick.pickedTeam,
      },
    ]
  })

  const since = (days: number) =>
    comparable.filter((g) => g.pick.gameDate >= now.minus({ days }).toJSDate())

  // The WEEKS_SHOWN full weeks before the current one, oldest first
  const thisWeek = now.setZone(ZONE).startOf('week')
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => {
    const start = thisWeek.minus({ weeks: WEEKS_SHOWN - i })
    const end = start.plus({ weeks: 1 })
    const inWeek = comparable.filter((g) => {
      const t = DateTime.fromJSDate(g.pick.gameDate)
      return t >= start && t < end
    })
    const { you, model } = summarizeScope(inWeek)
    return {
      weekStart: start.toISODate()!,
      games: inWeek.length,
      you: winRate(you),
      model: winRate(model),
    }
  })

  const teams = teamRecords(scored)
  // Ties go to the team with more games
  const games = (t: TeamRecord) => t.wins + t.losses
  const bestTeams = [...teams]
    .filter((t) => winRate(t)! >= 0.5)
    .sort((a, b) => winRate(b)! - winRate(a)! || games(b) - games(a))
    .slice(0, TEAMS_SHOWN)
  const toughestTeams = [...teams]
    .filter((t) => winRate(t)! < 0.5)
    .sort((a, b) => winRate(a)! - winRate(b)! || games(b) - games(a))
    .slice(0, TEAMS_SHOWN)

  return {
    scopes: {
      week: summarizeScope(since(SCOPE_DAYS.week)),
      month: summarizeScope(since(SCOPE_DAYS.month)),
      season: summarizeScope(comparable),
    },
    weeks,
    bestTeams,
    toughestTeams,
  }
}
