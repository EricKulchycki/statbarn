import { describe, expect, it } from 'vitest'
import {
  accuracyTone,
  confidenceGap,
  describeBrierSkill,
  describeConfidenceGap,
  formatDay,
  formatMonth,
  formatPct,
  formatPoints,
  formatRecord,
  formatScore,
  previousSeason,
  resolveAsOf,
  seasonLabel,
} from '../src/components/TrackRecord/presentation'
import { summarize } from '../src/lib/trackRecord'

const summary = (correct: number, games: number, avgConfidence: number) => ({
  ...summarize([]),
  games,
  correct,
  accuracy: games ? correct / games : null,
  avgConfidence: games ? avgConfidence : null,
})

describe('number formatting', () => {
  it('formats percentages and scores, with a dash for missing values', () => {
    expect(formatPct(0.56818)).toBe('56.8%')
    expect(formatPct(0.5, 0)).toBe('50%')
    expect(formatPct(null)).toBe('—')
    expect(formatScore(0.241085)).toBe('0.241')
    expect(formatScore(null)).toBe('—')
  })

  it('signs percentage points', () => {
    expect(formatPoints(0.034)).toBe('+3.4 pts')
    expect(formatPoints(-0.0167)).toBe('−1.7 pts')
    expect(formatPoints(0)).toBe('0.0 pts')
    expect(formatPoints(null)).toBe('—')
  })

  it('shows records as right–wrong', () => {
    expect(formatRecord(summary(300, 528, 0.58))).toBe('300–228')
  })
})

describe('dates and seasons', () => {
  it('labels seasons and steps back one', () => {
    expect(seasonLabel(20262027)).toBe('2026–27')
    expect(previousSeason(20262027)).toBe(20252026)
  })

  it('formats days and months', () => {
    expect(formatDay('2026-10-18')).toBe('Oct 18')
    expect(formatMonth('2026-10')).toBe('Oct 2026')
  })
})

describe('resolveAsOf', () => {
  const games = [
    { scheduleDate: '2026-04-10' },
    { scheduleDate: '2026-04-16' },
    { scheduleDate: '2026-03-01' },
  ]

  it('uses today for the current season', () => {
    expect(resolveAsOf(games, true, '2026-12-17')).toBe('2026-12-17')
  })

  it("uses a past season's last game day", () => {
    expect(resolveAsOf(games, false, '2026-12-17')).toBe('2026-04-16')
  })

  it('falls back to today without games', () => {
    expect(resolveAsOf([], false, '2026-12-17')).toBe('2026-12-17')
  })
})

describe('accuracyTone', () => {
  it('uses the badge thresholds', () => {
    expect(accuracyTone(0.49)).toBe('text-red-400')
    expect(accuracyTone(0.5)).toBe('text-amber-400')
    expect(accuracyTone(0.55)).toBe('text-emerald-400')
    expect(accuracyTone(null)).toBe('text-slate-500')
  })
})

describe('confidence gap', () => {
  it('compares hit rate with average stated confidence', () => {
    expect(confidenceGap(summary(55, 100, 0.6))).toBeCloseTo(-0.05)
    expect(confidenceGap(summary(0, 0, 0))).toBeNull()
  })

  it('names the direction', () => {
    expect(describeConfidenceGap(-0.05)).toBe('Overconfident')
    expect(describeConfidenceGap(0.05)).toBe('Underconfident')
    expect(describeConfidenceGap(0.004)).toBe('Confidence matches results')
    expect(describeConfidenceGap(null)).toBe('Not enough games yet')
  })
})

describe('describeBrierSkill', () => {
  it('reads better, worse or level against a coin flip', () => {
    expect(describeBrierSkill(0.0357)).toBe('3.6% better than a coin flip')
    expect(describeBrierSkill(-0.012)).toBe('1.2% worse than a coin flip')
    expect(describeBrierSkill(0)).toBe('Same as a coin flip')
    expect(describeBrierSkill(null)).toBe('Not enough games yet')
  })
})
