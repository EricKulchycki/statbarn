import { SeasonSelector } from '@/components/SeasonSelector'
import {
  Baselines,
  BiggestMisses,
  Confidence,
  FactorImpactCard,
  Headline,
  Months,
  Splits,
  Teams,
  Trend,
  Versions,
  Windows,
} from '@/components/TrackRecord/Sections'
import {
  previousSeason,
  resolveAsOf,
  seasonLabel,
} from '@/components/TrackRecord/presentation'
import { getTeams } from '@/data/teamsCache'
import { getCachedTrackRecordGames } from '@/lib/cache'
import { buildTrackRecord } from '@/lib/trackRecord'
import { getCurrentNHLSeason } from '@/utils/currentSeason'
import { DateTime } from 'luxon'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Model Track Record | Stat Barn',
  description: 'How accurate Statbarn’s NHL predictions have been',
}

// NHL schedule days are Eastern
const SCHEDULE_ZONE = 'America/New_York'

interface Props {
  searchParams: Promise<{ season?: string }>
}

// An explicit ?season= is respected even when empty; otherwise fall back to
// last season before this one has settled games, as the header chip does
async function loadSeason(requested: string | undefined) {
  const currentSeason = Number(getCurrentNHLSeason())
  const parsed = Number(requested)
  if (requested && Number.isInteger(parsed) && parsed > 0) {
    return {
      season: parsed,
      currentSeason,
      ...(await getCachedTrackRecordGames(parsed)),
    }
  }

  const current = await getCachedTrackRecordGames(currentSeason)
  if (current.games.length > 0) {
    return { season: currentSeason, currentSeason, ...current }
  }
  const prev = previousSeason(currentSeason)
  return {
    season: prev,
    currentSeason,
    ...(await getCachedTrackRecordGames(prev)),
  }
}

export default async function ModelTrackRecordPage({ searchParams }: Props) {
  const { season: requested } = await searchParams
  const [{ season, currentSeason, games, unpredicted }, teams] =
    await Promise.all([loadSeason(requested), getTeams()])

  const today = DateTime.now().setZone(SCHEDULE_ZONE).toISODate()!
  const asOf = resolveAsOf(games, season === currentSeason, today)
  const record = buildTrackRecord(games, asOf)

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-white">
            Model Track Record
          </h1>
          <p className="text-gray-400">
            Every {seasonLabel(season)} prediction Statbarn made before puck
            drop, graded against the final score.
          </p>
        </div>
        <SeasonSelector currentSeason={season} />
      </div>

      {record.overall.games === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-slate-400">
          No settled predictions for the {seasonLabel(season)} season yet.
        </p>
      ) : (
        <div className="space-y-4">
          <Headline record={record} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Windows record={record} asOf={asOf} />
            <Baselines record={record} />
          </div>
          <Trend record={record} />
          <Confidence record={record} />
          <Versions record={record} />
          <Splits record={record} />
          {record.factorImpact && (
            <FactorImpactCard impact={record.factorImpact} />
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <BiggestMisses misses={record.biggestMisses} teams={teams} />
            <Months record={record} />
          </div>
          <Teams record={record} teams={teams} />
        </div>
      )}

      {unpredicted > 0 && (
        <p className="mt-6 text-xs text-slate-500">
          {unpredicted} settled {unpredicted === 1 ? 'game has' : 'games have'}{' '}
          no stored prediction and {unpredicted === 1 ? 'is' : 'are'} left out
          here. The header accuracy counts {unpredicted === 1 ? 'it' : 'them'}{' '}
          as misses.
        </p>
      )}
    </div>
  )
}
