import { RecordScope, ScopeRecord, WinLoss, winRate } from '@/lib/pickRecord'
import { DateTime } from 'luxon'

export const SCOPE_TABS: { scope: RecordScope; label: string }[] = [
  { scope: 'week', label: 'Last 7 days' },
  { scope: 'month', label: '30 days' },
  { scope: 'season', label: 'Season' },
]

export function formatRate(record: WinLoss): string {
  const rate = winRate(record)
  return rate === null ? '–' : `${(rate * 100).toFixed(1)}%`
}

export function formatRecord(record: WinLoss): string {
  return `${record.wins}–${record.losses}`
}

export type VerdictTone = 'ahead' | 'behind' | 'level' | 'none'

export function verdict(scope: ScopeRecord): {
  tone: VerdictTone
  text: string
} {
  const you = winRate(scope.you)
  const model = winRate(scope.model)
  if (you === null || model === null) {
    return { tone: 'none', text: 'No scored picks in this range yet' }
  }

  const points = (you - model) * 100
  const shown = Math.abs(points).toFixed(1)
  // Within rounding of zero reads as level
  if (shown === '0.0') {
    return { tone: 'level', text: 'You’re level with the model' }
  }
  return points > 0
    ? { tone: 'ahead', text: `You’re ${shown} pts ahead of the model` }
    : { tone: 'behind', text: `You’re ${shown} pts behind the model` }
}

export function weekLabel(weekStart: string): string {
  return DateTime.fromISO(weekStart).toFormat('LLL d')
}

// Bar height as a percent of the chart; empty weeks draw no bar
export function barHeight(rate: number | null): number {
  return rate === null ? 0 : Math.round(rate * 100)
}

export function teamLogo(abbrev: string): string {
  return `https://assets.nhle.com/logos/nhl/svg/${abbrev}_light.svg`
}
