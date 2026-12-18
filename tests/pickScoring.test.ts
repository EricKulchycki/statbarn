import { describe, expect, it } from 'vitest'
import {
  calculatePoints,
  GameResult,
  ScorablePick,
  settlePicks,
  summarizePicks,
} from '../src/lib/pickScoring'

const SEASON = 20262027

function pick(
  gameId: number,
  day: number,
  pickedTeam: string,
  extra: Partial<ScorablePick> = {}
): ScorablePick {
  return {
    gameId,
    gameDate: new Date(Date.UTC(2026, 9, day, 23)),
    season: SEASON,
    pickedTeam,
    ...extra,
  }
}

// Statbarn picked TOR; the winner varies per test
const result = (winner: string, statbarnPick: string | null = 'TOR') =>
  ({ winner, statbarnPick }) satisfies GameResult

describe('calculatePoints', () => {
  it('scores 1 for a correct pick that agreed with Statbarn', () => {
    expect(calculatePoints(pick(1, 1, 'TOR'), result('TOR'), 0)).toBe(1)
  })

  it('scores 0 for a wrong pick, whatever the bonuses', () => {
    expect(
      calculatePoints(pick(1, 1, 'BOS', { confidence: 5 }), result('TOR'), 25)
    ).toBe(0)
  })

  it('adds the upset and beat-Statbarn bonuses for a correct contrarian pick', () => {
    // 1 base + 1 upset + 2 beat Statbarn
    expect(calculatePoints(pick(1, 1, 'BOS'), result('BOS'), 0)).toBe(4)
  })

  it('gives no Statbarn bonuses when there was no prediction', () => {
    expect(calculatePoints(pick(1, 1, 'BOS'), result('BOS', null), 0)).toBe(1)
  })

  it('adds the max-confidence and streak bonuses', () => {
    const p = pick(1, 1, 'TOR', { confidence: 5 })
    expect(calculatePoints(p, result('TOR'), 4)).toBe(2)
    expect(calculatePoints(p, result('TOR'), 5)).toBe(3)
    expect(calculatePoints(p, result('TOR'), 10)).toBe(4)
    expect(calculatePoints(p, result('TOR'), 20)).toBe(5)
  })
})

describe('settlePicks', () => {
  it('settles a pick even when an earlier pick is already settled', () => {
    // The original job could never match this user again
    const picks = [
      pick(1, 1, 'TOR', { isCorrect: true, actualWinner: 'TOR', points: 1 }),
      pick(2, 2, 'TOR'),
    ]
    const settled = settlePicks(picks, new Map([[2, result('TOR')]]))

    expect(settled.map((p) => p.gameId)).toEqual([2])
    expect(picks[1]).toMatchObject({
      isCorrect: true,
      actualWinner: 'TOR',
      points: 1,
      beatStatbarn: false,
    })
  })

  it('leaves settled picks and picks without a result alone', () => {
    const picks = [
      pick(1, 1, 'TOR', { isCorrect: false, actualWinner: 'BOS', points: 0 }),
      pick(2, 2, 'TOR'),
    ]
    const settled = settlePicks(picks, new Map([[1, result('TOR')]]))

    expect(settled).toEqual([])
    expect(picks[0].isCorrect).toBe(false)
    expect(picks[1].isCorrect).toBeUndefined()
  })

  it('builds the streak bonus in game order, regardless of array order', () => {
    // Six correct picks stored out of order; the sixth follows a streak of 5
    const picks = [6, 3, 1, 5, 2, 4].map((day) => pick(day, day, 'TOR'))
    const results = new Map(picks.map((p) => [p.gameId, result('TOR')]))
    settlePicks(picks, results)

    const pointsByDay = [...picks]
      .sort((a, b) => a.gameId - b.gameId)
      .map((p) => p.points)
    expect(pointsByDay).toEqual([1, 1, 1, 1, 1, 2])
  })

  it('resets the streak after a wrong pick', () => {
    const picks = [1, 2, 3, 4, 5].map((day) => pick(day, day, 'TOR'))
    picks.push(pick(6, 6, 'BOS'), pick(7, 7, 'TOR'))
    const results = new Map(picks.map((p) => [p.gameId, result('TOR')]))
    settlePicks(picks, results)

    expect(picks[6].points).toBe(1)
  })

  it('marks beat-Statbarn only for correct contrarian picks', () => {
    const picks = [pick(1, 1, 'BOS'), pick(2, 2, 'BOS')]
    settlePicks(
      picks,
      new Map([
        [1, result('BOS')],
        [2, result('TOR')],
      ])
    )
    expect(picks.map((p) => p.beatStatbarn)).toEqual([true, false])
  })
})

describe('summarizePicks', () => {
  it('derives totals, ignoring pending picks for accuracy', () => {
    const summary = summarizePicks([
      pick(1, 1, 'TOR', { isCorrect: true, points: 1 }),
      pick(2, 2, 'TOR', { isCorrect: true, points: 4, beatStatbarn: true }),
      pick(3, 3, 'TOR', { isCorrect: false, points: 0 }),
      pick(4, 4, 'TOR'),
    ])

    expect(summary).toMatchObject({
      totalPicks: 4,
      correctPicks: 2,
      totalPoints: 5,
      beatStatbarnCount: 1,
      currentStreak: 0,
      longestStreak: 2,
    })
    expect(summary.accuracy).toBeCloseTo((2 / 3) * 100)
  })

  it('keeps per-season stats separate', () => {
    const summary = summarizePicks([
      pick(1, 1, 'TOR', { season: 20252026, isCorrect: true, points: 1 }),
      pick(2, 2, 'TOR', { isCorrect: false, points: 0 }),
      pick(3, 3, 'TOR'),
    ])

    expect(summary.seasonStats).toEqual([
      { season: 20252026, picks: 1, correct: 1, accuracy: 100, points: 1 },
      { season: SEASON, picks: 2, correct: 0, accuracy: 0, points: 0 },
    ])
  })

  it('reports zero accuracy with nothing settled', () => {
    expect(summarizePicks([pick(1, 1, 'TOR')]).accuracy).toBe(0)
  })
})
