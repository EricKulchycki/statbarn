import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import {
  buildPickRecord,
  MIN_TEAM_GAMES,
  RecordedPick,
  WEEKS_SHOWN,
  winRate,
} from '../src/lib/pickRecord'

const SEASON = 20262027
// Sunday Nov 8, 2026, 6 pm Eastern
const NOW = DateTime.fromISO('2026-11-08T18:00:00', {
  zone: 'America/New_York',
})

let nextId = 1

// A scored TOR @ BOS pick, `daysAgo` before NOW. The home team BOS won
// unless homeWon is false.
function pick(
  daysAgo: number,
  pickedTeam: string,
  {
    homeWon = true,
    home = 'BOS',
    away = 'TOR',
    season = SEASON,
  }: { homeWon?: boolean; home?: string; away?: string; season?: number } = {}
): RecordedPick {
  const winner = homeWon ? home : away
  return {
    gameId: nextId++,
    gameDate: NOW.minus({ days: daysAgo }).toJSDate(),
    season,
    pickedTeam,
    homeTeam: home,
    awayTeam: away,
    isCorrect: pickedTeam === winner,
    actualWinner: winner,
  }
}

// The model picked `team` in every listed game
const modelPicked = (team: string, picks: RecordedPick[]) =>
  new Map(picks.map((p) => [p.gameId, team]))

describe('buildPickRecord scopes', () => {
  it('scores you and the model on the same games', () => {
    const picks = [
      pick(1, 'BOS'), // you right, model (TOR) wrong
      pick(2, 'TOR'), // you wrong, model wrong
      pick(3, 'BOS', { homeWon: false }), // you wrong, model right
    ]
    const { season } = buildPickRecord(
      picks,
      modelPicked('TOR', picks),
      SEASON,
      NOW
    ).scopes

    expect(season.you).toEqual({ wins: 1, losses: 2 })
    expect(season.model).toEqual({ wins: 1, losses: 2 })
    // Against the model in games 1 and 3: right once, wrong once
    expect(season.against).toEqual({ wins: 1, losses: 1 })
  })

  it('leaves out games the model never predicted, unscored picks and other seasons', () => {
    const counted = pick(1, 'BOS')
    const noModel = pick(2, 'BOS')
    const pending = { ...pick(3, 'BOS'), isCorrect: undefined }
    const lastSeason = pick(4, 'BOS', { season: 20252026 })
    const picks = [counted, noModel, pending, lastSeason]
    const modelPicks = modelPicked('BOS', [counted, pending, lastSeason])

    const { season } = buildPickRecord(picks, modelPicks, SEASON, NOW).scopes
    expect(season.you).toEqual({ wins: 1, losses: 0 })
  })

  it('limits the week and month scopes by game date', () => {
    const picks = [pick(2, 'BOS'), pick(10, 'BOS'), pick(45, 'BOS')]
    const { scopes } = buildPickRecord(
      picks,
      modelPicked('BOS', picks),
      SEASON,
      NOW
    )

    expect(scopes.week.you.wins).toBe(1)
    expect(scopes.month.you.wins).toBe(2)
    expect(scopes.season.you.wins).toBe(3)
  })
})

describe('buildPickRecord weeks', () => {
  it('reports the four full weeks before this one, oldest first', () => {
    // NOW is Sunday Nov 8, so this week started Monday Nov 2
    const { weeks } = buildPickRecord([], new Map(), SEASON, NOW)
    expect(weeks.map((w) => w.weekStart)).toEqual([
      '2026-10-05',
      '2026-10-12',
      '2026-10-19',
      '2026-10-26',
    ])
    expect(weeks).toHaveLength(WEEKS_SHOWN)
    expect(weeks[0]).toMatchObject({ games: 0, you: null, model: null })
  })

  it('splits accuracy by week and skips this week', () => {
    const picks = [
      pick(3, 'BOS'), // Thu Nov 5: this week, not shown
      pick(9, 'BOS'), // Fri Oct 30
      pick(10, 'TOR'), // Thu Oct 29
    ]
    const { weeks } = buildPickRecord(
      picks,
      modelPicked('BOS', picks),
      SEASON,
      NOW
    )

    expect(weeks[3]).toEqual({
      weekStart: '2026-10-26',
      games: 2,
      you: 0.5,
      model: 1,
    })
  })

  it('uses Eastern dates for a late game that is the next day in UTC', () => {
    // 10:30 pm Eastern on Sunday Oct 25 is Monday 02:30 UTC
    const late: RecordedPick = {
      ...pick(0, 'BOS'),
      gameDate: new Date('2026-10-26T02:30:00Z'),
    }
    const { weeks } = buildPickRecord(
      [late],
      modelPicked('BOS', [late]),
      SEASON,
      NOW
    )
    expect(weeks[2].games).toBe(1) // week of Oct 19
    expect(weeks[3].games).toBe(0)
  })
})

describe('buildPickRecord teams', () => {
  // n games at `home`, each against a one-off opponent (too few games to list)
  let opponent = 0
  const games = (n: number, right: boolean, home: string) =>
    Array.from({ length: n }, (_, i) => {
      const away = `X${opponent++}`
      return pick(i + 1, right ? home : away, { home, away })
    })

  it('lists best and toughest teams, needing enough games', () => {
    const picks = [
      ...games(4, true, 'COL'), // 4–0
      ...games(3, true, 'OTT'), // 3–0
      ...games(2, true, 'EDM'), // too few games
      ...games(3, false, 'CHI'), // 0–3
      ...games(1, true, 'SEA'),
      ...games(3, false, 'SEA'), // 1–3
    ]
    const record = buildPickRecord(picks, new Map(), SEASON, NOW)

    expect(record.bestTeams.map((t) => t.team)).toEqual(['COL', 'OTT'])
    expect(record.toughestTeams.map((t) => t.team)).toEqual(['CHI', 'SEA'])
    expect(record.toughestTeams[1]).toMatchObject({ wins: 1, losses: 3 })
    expect(MIN_TEAM_GAMES).toBe(3)
  })

  it('breaks ties in win rate by games played', () => {
    const picks = [...games(3, true, 'OTT'), ...games(5, true, 'COL')]
    const { bestTeams } = buildPickRecord(picks, new Map(), SEASON, NOW)
    expect(bestTeams.map((t) => t.team)).toEqual(['COL', 'OTT'])
  })

  it('never lists a team as both best and toughest', () => {
    const picks = [...games(2, true, 'COL'), ...games(2, false, 'COL')]
    const record = buildPickRecord(picks, new Map(), SEASON, NOW)
    expect(record.bestTeams.map((t) => t.team)).toEqual(['COL'])
    expect(record.toughestTeams).toEqual([])
  })
})

describe('winRate', () => {
  it('is null with no games', () => {
    expect(winRate({ wins: 0, losses: 0 })).toBeNull()
    expect(winRate({ wins: 3, losses: 1 })).toBe(0.75)
  })
})
