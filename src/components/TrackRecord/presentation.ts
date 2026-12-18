// Pure display helpers for the track record page, kept out of components so
// every formatting decision is unit-testable.
import type { RecordSummary, TrackRecordGame } from '@/lib/trackRecord'
import { DateTime } from 'luxon'

const EMPTY = '—'

export function formatPct(value: number | null, digits = 1): string {
  return value === null ? EMPTY : `${(value * 100).toFixed(digits)}%`
}

export function formatScore(value: number | null, digits = 3): string {
  return value === null ? EMPTY : value.toFixed(digits)
}

// Signed percentage points, e.g. "+3.4 pts"
export function formatPoints(value: number | null, digits = 1): string {
  if (value === null) return EMPTY
  const pts = value * 100
  const sign = pts > 0 ? '+' : pts < 0 ? '−' : ''
  return `${sign}${Math.abs(pts).toFixed(digits)} pts`
}

// Right–wrong, e.g. "300–228"
export function formatRecord(summary: RecordSummary): string {
  return `${summary.correct}–${summary.games - summary.correct}`
}

// 20262027 → "2026–27"
export function seasonLabel(season: number): string {
  const start = String(season).slice(0, 4)
  return `${start}–${String(season).slice(6)}`
}

// "2026-10-18" → "Oct 18"
export function formatDay(isoDate: string): string {
  return DateTime.fromISO(isoDate).toFormat('LLL d')
}

// "2026-10" → "Oct 2026"
export function formatMonth(yearMonth: string): string {
  return DateTime.fromISO(`${yearMonth}-01`).toFormat('LLL yyyy')
}

export function previousSeason(season: number): number {
  const startYear = Math.floor(season / 10000)
  return (startYear - 1) * 10000 + startYear
}

// Day the dated windows end on: today for the live season, otherwise the
// season's last game so "last 7 days" means the season's final week
export function resolveAsOf(
  games: Pick<TrackRecordGame, 'scheduleDate'>[],
  isCurrentSeason: boolean,
  today: string
): string {
  if (isCurrentSeason || games.length === 0) return today
  return games.reduce(
    (latest, g) => (g.scheduleDate > latest ? g.scheduleDate : latest),
    games[0].scheduleDate
  )
}

// Matches AccuracyBadge's thresholds
export function accuracyTone(accuracy: number | null): string {
  if (accuracy === null) return 'text-slate-500'
  if (accuracy < 0.5) return 'text-red-400'
  if (accuracy < 0.55) return 'text-amber-400'
  return 'text-emerald-400'
}

// Positive when the model's picks won more often than it said they would
export function confidenceGap(summary: RecordSummary): number | null {
  if (summary.accuracy === null || summary.avgConfidence === null) return null
  return summary.accuracy - summary.avgConfidence
}

export function describeConfidenceGap(gap: number | null): string {
  if (gap === null) return 'Not enough games yet'
  if (Math.abs(gap) < 0.01) return 'Confidence matches results'
  return gap < 0 ? 'Overconfident' : 'Underconfident'
}

// Brier skill against a coin flip, e.g. "3.6% better than a coin flip"
export function describeBrierSkill(skill: number | null): string {
  if (skill === null) return 'Not enough games yet'
  const pct = `${Math.abs(skill * 100).toFixed(1)}%`
  if (skill > 0) return `${pct} better than a coin flip`
  if (skill < 0) return `${pct} worse than a coin flip`
  return 'Same as a coin flip'
}
