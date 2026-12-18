import { describe, expect, it } from 'vitest'
import {
  buildEloJourney,
  buildTeamCallRecord,
  eloRank,
  MIN_SAMPLE,
  recentEloChange,
  TeamGame,
  wasCalledCorrectly,
} from '../src/lib/teamProfile'
import { TrackRecordGame } from '../src/lib/trackRecord'

let nextId = 1

function teamGame(overrides: Partial<TeamGame> = {}): TeamGame {
  return {
    gameId: nextId++,
    scheduleDate: '2026-10-10',
    opponent: 'MTL',
    isHome: true,
    eloBefore: 1500,
    eloAfter: 1505,
    eloChange: 5,
    won: true,
    goalsFor: 3,
    goalsAgainst: 1,
    winProbability: 0.6,
    predictedWin: true,
    ...overrides,
  }
}

const unsettled = (overrides: Partial<TeamGame> = {}) =>
  teamGame({
    eloAfter: null,
    eloChange: null,
    won: null,
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  })

// Home-side league game; `homeProb` >= 0.5 means we picked the home team
function leagueGame(
  homeTeam: string,
  awayTeam: string,
  homeProb: number,
  homeWon: boolean,
  scheduleDate = '2026-10-10'
): TrackRecordGame {
  return {
    gameId: nextId++,
    scheduleDate,
    homeTeam,
    awayTeam,
    homeWinProbability: homeProb,
    predictedHomeWin: homeProb >= 0.5,
    homeWon,
    homeScore: homeWon ? 3 : 1,
    awayScore: homeWon ? 1 : 3,
    modelVersion: 'v3',
  }
}

describe('wasCalledCorrectly', () => {
  it('compares our pick with the result', () => {
    expect(
      wasCalledCorrectly(teamGame({ predictedWin: true, won: true }))
    ).toBe(true)
    expect(
      wasCalledCorrectly(teamGame({ predictedWin: false, won: true }))
    ).toBe(false)
  })

  it('is null for unsettled or unpredicted games', () => {
    expect(wasCalledCorrectly(unsettled())).toBeNull()
    expect(wasCalledCorrectly(teamGame({ predictedWin: null }))).toBeNull()
  })
})

describe('buildEloJourney', () => {
  it('starts at the season start rating, then one point per settled game', () => {
    const points = buildEloJourney({
      season: 20262027,
      startElo: 1490,
      games: [
        teamGame({ scheduleDate: '2026-10-08', eloAfter: 1496, eloChange: 6 }),
        teamGame({
          scheduleDate: '2026-10-10',
          eloAfter: 1491,
          eloChange: -5,
          won: false,
        }),
        unsettled({ scheduleDate: '2026-10-12' }),
      ],
    })
    expect(points.map((p) => [p.game, p.elo])).toEqual([
      [0, 1490],
      [1, 1496],
      [2, 1491],
    ])
    expect(points[0].scheduleDate).toBeNull()
    expect(points[2].won).toBe(false)
  })
})

describe('recentEloChange', () => {
  it('sums the last N settled games and skips unsettled ones', () => {
    const games = [
      teamGame({ eloChange: 10 }),
      teamGame({ eloChange: -4 }),
      teamGame({ eloChange: 6 }),
      unsettled(),
    ]
    expect(recentEloChange(games, 2)).toEqual({ games: 2, change: 2 })
  })

  it('uses what there is early in a season', () => {
    expect(recentEloChange([teamGame({ eloChange: 3 })])).toEqual({
      games: 1,
      change: 3,
    })
    expect(recentEloChange([])).toEqual({ games: 0, change: 0 })
  })
})

describe('eloRank', () => {
  const elos = [
    { abbrev: 'TOR', elo: 1520 },
    { abbrev: 'ARI', elo: 1600 },
    { abbrev: 'MTL', elo: 1540 },
  ]

  it('ranks by Elo and leaves out Arizona', () => {
    expect(eloRank(elos, 'MTL')).toBe(1)
    expect(eloRank(elos, 'TOR')).toBe(2)
  })

  it('is null for an unknown team', () => {
    expect(eloRank(elos, 'XXX')).toBeNull()
  })
})

describe('buildTeamCallRecord', () => {
  const league = [
    // TOR at home, picked, won: right
    leagueGame('TOR', 'MTL', 0.65, true, '2026-10-01'),
    // TOR away, we picked BOS (home), TOR won: wrong
    leagueGame('BOS', 'TOR', 0.55, false, '2026-10-03'),
    // TOR away, we picked TOR (home prob < 0.5), TOR won: right
    leagueGame('OTT', 'TOR', 0.4, false, '2026-10-05'),
    // Not a TOR game
    leagueGame('MTL', 'BOS', 0.6, false, '2026-10-05'),
  ]

  it('only counts games involving the team', () => {
    const record = buildTeamCallRecord(league, 'TOR')
    expect(record.overall.games).toBe(3)
    expect(record.overall.correct).toBe(2)
    expect(record.league.games).toBe(4)
  })

  it('splits games by whether we picked the team', () => {
    const record = buildTeamCallRecord(league, 'TOR')
    expect(record.pickedFor.games).toBe(2)
    expect(record.pickedFor.correct).toBe(2)
    expect(record.pickedAgainst.games).toBe(1)
    expect(record.pickedAgainst.correct).toBe(0)
  })

  it('starts the running line at MIN_SAMPLE games and ends at overall accuracy', () => {
    const many = Array.from({ length: MIN_SAMPLE + 2 }, (_, i) =>
      leagueGame(
        'TOR',
        'MTL',
        0.6,
        i % 2 === 0,
        `2026-10-${String(i + 1).padStart(2, '0')}`
      )
    )
    const record = buildTeamCallRecord(many, 'TOR')
    expect(record.running[0].games).toBe(MIN_SAMPLE)
    expect(record.running).toHaveLength(3)
    expect(record.running.at(-1)!.accuracy).toBe(record.overall.accuracy)
  })
})

describe('small samples', () => {
  it('reports 0% for 0 of 4, not a blank', () => {
    // We picked the home team against TOR four times, and TOR won every time
    const record = buildTeamCallRecord(
      Array.from({ length: 4 }, () => leagueGame('MTL', 'TOR', 0.6, false)),
      'TOR'
    )
    expect(record.pickedAgainst.games).toBe(4)
    expect(record.pickedAgainst.accuracy).toBe(0)
  })

  it('has no accuracy only when there are no games', () => {
    const record = buildTeamCallRecord(
      [leagueGame('MTL', 'TOR', 0.6, false)],
      'TOR'
    )
    expect(record.pickedFor.games).toBe(0)
    expect(record.pickedFor.accuracy).toBeNull()
  })
})
