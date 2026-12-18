import { describe, expect, it } from 'vitest'
import { getConfidenceTier } from '../src/components/MatchupModal/presentation'
import {
  buildBiggestMisses,
  buildCumulative,
  buildFactorImpact,
  buildMargins,
  buildMonths,
  buildStreaks,
  buildTeams,
  buildTiers,
  buildTrackRecord,
  buildVersions,
  buildWindows,
  summarize,
  tierFor,
  TrackRecordGame,
} from '../src/lib/trackRecord'

let nextId = 1

// Home team favoured at `homeProb`; `homeWon` settles it
function game(
  scheduleDate: string,
  homeProb: number,
  homeWon: boolean,
  overrides: Partial<TrackRecordGame> = {}
): TrackRecordGame {
  return {
    gameId: nextId++,
    scheduleDate,
    homeTeam: 'TOR',
    awayTeam: 'MTL',
    homeWinProbability: homeProb,
    predictedHomeWin: homeProb >= 0.5,
    homeWon,
    homeScore: homeWon ? 3 : 1,
    awayScore: homeWon ? 1 : 3,
    modelVersion: 'v2',
    ...overrides,
  }
}

describe('summarize', () => {
  it('returns nulls for no games', () => {
    expect(summarize([])).toEqual({
      games: 0,
      correct: 0,
      accuracy: null,
      brier: null,
      logLoss: null,
      avgConfidence: null,
    })
  })

  it('scores picks on either side', () => {
    const s = summarize([
      game('2025-10-10', 0.7, true), // home pick, right
      game('2025-10-11', 0.4, false), // away pick at 60%, right
      game('2025-10-12', 0.8, false), // home pick, wrong
    ])
    expect(s.games).toBe(3)
    expect(s.correct).toBe(2)
    expect(s.accuracy).toBeCloseTo(2 / 3)
    expect(s.brier).toBeCloseTo((0.09 + 0.16 + 0.64) / 3)
    expect(s.logLoss).toBeCloseTo(
      -(Math.log(0.7) + Math.log(0.6) + Math.log(0.2)) / 3
    )
    expect(s.avgConfidence).toBeCloseTo((0.7 + 0.6 + 0.8) / 3)
  })

  it('keeps log loss finite for a certain miss', () => {
    expect(
      Number.isFinite(summarize([game('2025-10-10', 1, false)]).logLoss)
    ).toBe(true)
  })

  it('uses the stored pick, not the probability, to judge correctness', () => {
    // A 50% game the model stored as an away pick
    const s = summarize([
      game('2025-10-10', 0.5, false, { predictedHomeWin: false }),
    ])
    expect(s.correct).toBe(1)
  })
})

describe('tierFor', () => {
  it('matches the matchup modal cut-offs', () => {
    expect(tierFor(0.5)).toBe('Toss-up')
    expect(tierFor(0.5999)).toBe('Toss-up')
    expect(tierFor(0.6)).toBe('Lean')
    expect(tierFor(0.6999)).toBe('Lean')
    expect(tierFor(0.7)).toBe('Strong')
    expect(tierFor(0.95)).toBe('Strong')
  })

  it('agrees with getConfidenceTier everywhere', () => {
    for (let p = 0.5; p <= 1; p += 0.005) {
      expect(tierFor(p)).toBe(getConfidenceTier(p))
    }
  })
})

describe('buildWindows', () => {
  const games = [
    game('2025-12-10', 0.6, true), // last 7 days (inclusive end)
    game('2025-12-04', 0.6, false), // last 7 days (inclusive start)
    game('2025-12-03', 0.6, true), // last 30 only
    game('2025-11-11', 0.6, true), // last 30 (inclusive start)
    game('2025-11-10', 0.6, true), // season only
  ]

  it('counts days inclusively back from asOf', () => {
    const [week, month, season] = buildWindows(games, '2025-12-10')
    expect(week.summary.games).toBe(2)
    expect(month.summary.games).toBe(4)
    expect(season.summary.games).toBe(5)
    expect(season.days).toBeNull()
  })

  it('ignores games after asOf in dated windows', () => {
    const [week] = buildWindows(
      [...games, game('2025-12-11', 0.6, true)],
      '2025-12-10'
    )
    expect(week.summary.games).toBe(2)
  })
})

describe('buildTiers', () => {
  it('buckets by the probability given to the pick', () => {
    const tiers = buildTiers([
      game('2025-10-10', 0.55, true),
      game('2025-10-10', 0.35, true), // away pick at 65%
      game('2025-10-10', 0.75, false),
      game('2025-10-10', 0.2, false), // away pick at 80%
    ])
    expect(
      tiers.map((t) => [t.tier, t.summary.games, t.summary.correct])
    ).toEqual([
      ['Toss-up', 1, 1],
      ['Lean', 1, 0],
      ['Strong', 2, 1],
    ])
  })
})

describe('buildVersions', () => {
  it('groups by version in order of first use with date ranges', () => {
    const versions = buildVersions([
      game('2025-11-05', 0.6, true, { modelVersion: 'v3' }),
      game('2025-10-01', 0.6, true, { modelVersion: 'v2' }),
      game('2025-10-20', 0.6, false, { modelVersion: 'v2' }),
    ])
    expect(versions.map((v) => [v.version, v.firstDate, v.lastDate])).toEqual([
      ['v2', '2025-10-01', '2025-10-20'],
      ['v3', '2025-11-05', '2025-11-05'],
    ])
    expect(versions[0].summary.correct).toBe(1)
  })
})

describe('buildMonths', () => {
  it('groups by schedule month, oldest first', () => {
    const months = buildMonths([
      game('2025-11-02', 0.6, true),
      game('2025-10-30', 0.6, false),
      game('2025-10-01', 0.6, true),
    ])
    expect(months.map((m) => [m.month, m.summary.games])).toEqual([
      ['2025-10', 2],
      ['2025-11', 1],
    ])
  })
})

describe('buildCumulative', () => {
  it('emits one season-to-date point per game day', () => {
    const points = buildCumulative([
      game('2025-10-02', 0.6, false),
      game('2025-10-01', 0.6, true),
      game('2025-10-01', 0.6, true),
    ])
    expect(points).toHaveLength(2)
    expect(points[0]).toMatchObject({
      date: '2025-10-01',
      games: 2,
      accuracy: 1,
    })
    expect(points[0].brier).toBeCloseTo(0.16)
    expect(points[1]).toMatchObject({ date: '2025-10-02', games: 3 })
    expect(points[1].accuracy).toBeCloseTo(2 / 3)
    expect(points[1].brier).toBeCloseTo((0.16 * 2 + 0.36) / 3)
  })
})

describe('buildStreaks', () => {
  it('tracks current and longest runs in schedule order', () => {
    const s = buildStreaks([
      game('2025-10-05', 0.6, false),
      game('2025-10-01', 0.6, true),
      game('2025-10-02', 0.6, true),
      game('2025-10-03', 0.6, true),
      game('2025-10-04', 0.6, false),
    ])
    expect(s).toEqual({
      current: { kind: 'wrong', length: 2 },
      longestCorrect: 3,
      longestWrong: 2,
    })
  })

  it('has no current streak without games', () => {
    expect(buildStreaks([])).toEqual({
      current: null,
      longestCorrect: 0,
      longestWrong: 0,
    })
  })
})

describe('buildMargins', () => {
  it('splits by final goal difference', () => {
    const margins = buildMargins([
      game('2025-10-01', 0.6, true, { homeScore: 2, awayScore: 1 }),
      game('2025-10-01', 0.6, true, { homeScore: 4, awayScore: 2 }),
      game('2025-10-01', 0.6, false, { homeScore: 0, awayScore: 5 }),
    ])
    expect(margins.map((m) => [m.label, m.summary.games])).toEqual([
      ['1 goal', 1],
      ['2 goals', 1],
      ['3+ goals', 1],
    ])
  })
})

describe('buildFactorImpact', () => {
  it('is null when no game was adjusted', () => {
    expect(
      buildFactorImpact([
        game('2025-10-01', 0.6, true),
        game('2025-10-01', 0.6, true, { baseHomeWinProbability: 0.6 }),
      ])
    ).toBeNull()
  })

  it('compares adjusted and pre-factor calls on adjusted games only', () => {
    const impact = buildFactorImpact([
      // Factor flipped the pick to the away side, which was right
      game('2025-10-01', 0.45, false, { baseHomeWinProbability: 0.55 }),
      game('2025-10-02', 0.7, true),
    ])!
    expect(impact.games).toBe(1)
    expect(impact.adjusted.correct).toBe(1)
    expect(impact.base.correct).toBe(0)
    expect(impact.adjusted.brier).toBeCloseTo(0.2025)
    expect(impact.base.brier).toBeCloseTo(0.3025)
  })
})

describe('buildBiggestMisses', () => {
  it('lists the most confident wrong picks first', () => {
    const misses = buildBiggestMisses(
      [
        game('2025-10-01', 0.65, false),
        game('2025-10-02', 0.2, true, { homeScore: 4, awayScore: 3 }),
        game('2025-10-03', 0.9, true),
        game('2025-10-04', 0.55, false),
      ],
      2
    )
    expect(misses).toHaveLength(2)
    expect(misses[0]).toMatchObject({
      pickedTeam: 'MTL',
      winner: 'TOR',
      loser: 'MTL',
      winnerScore: 4,
      loserScore: 3,
    })
    expect(misses[0].pickProbability).toBeCloseTo(0.8)
    expect(misses[1].pickProbability).toBeCloseTo(0.65)
  })
})

describe('buildTeams', () => {
  it('counts each game for both teams, best predicted first', () => {
    const teams = buildTeams([
      game('2025-10-01', 0.6, true, { homeTeam: 'TOR', awayTeam: 'MTL' }),
      game('2025-10-02', 0.6, false, { homeTeam: 'BOS', awayTeam: 'MTL' }),
    ])
    expect(
      teams.map((t) => [t.triCode, t.summary.games, t.summary.correct])
    ).toEqual([
      ['TOR', 1, 1],
      ['MTL', 2, 1],
      ['BOS', 1, 0],
    ])
  })
})

describe('buildTrackRecord', () => {
  it('builds every section from the same games', () => {
    const games = [
      game('2025-10-01', 0.7, true),
      game('2025-10-02', 0.3, true),
      game('2025-10-03', 0.6, false, { baseHomeWinProbability: 0.65 }),
    ]
    const record = buildTrackRecord(games, '2025-10-03')
    expect(record.overall.games).toBe(3)
    expect(record.brierSkill).toBeCloseTo(1 - record.overall.brier! / 0.25)
    expect(record.baselines.homeWinRate).toBeCloseTo(2 / 3)
    expect(record.sides.pickedHome.games).toBe(2)
    expect(record.sides.pickedAway.games).toBe(1)
    expect(record.calibration.reduce((n, b) => n + b.games, 0)).toBe(3)
    expect(record.factorImpact?.games).toBe(1)
    expect(record.windows[2].summary).toEqual(record.overall)
  })

  it('handles a season with no settled games', () => {
    const record = buildTrackRecord([], '2025-10-01')
    expect(record.overall.games).toBe(0)
    expect(record.brierSkill).toBeNull()
    expect(record.baselines.homeWinRate).toBeNull()
    expect(record.calibration).toEqual([])
    expect(record.versions).toEqual([])
    expect(record.streaks.current).toBeNull()
    expect(record.factorImpact).toBeNull()
    expect(record.biggestMisses).toEqual([])
    expect(record.teams).toEqual([])
  })
})
