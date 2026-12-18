import { GapChip } from '@/components/ui/GapChip'
import type { TeamProfile } from '@/data/teamProfile'
import { ordinal, standingsGap } from '@/lib/standingsGap'
import type { RecentEloChange } from '@/lib/teamProfile'
import type { Standing } from '@/types/standings'
import { Divider } from '@heroui/react'
import Image from 'next/image'

interface Props {
  profile: TeamProfile
  elo: number | null
  rank: number | null
  standing: Standing | undefined
  recent: RecentEloChange
  color: string
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

function formatChange(change: number): string {
  const sign = change > 0 ? '+' : change < 0 ? '−' : ''
  return `${sign}${Math.abs(change).toFixed(1)}`
}

function Fact({
  label,
  value,
  valueClassName = 'text-slate-200',
}: {
  label: string
  value: string
  valueClassName?: string
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={`mt-0.5 text-sm font-semibold tabular-nums ${valueClassName}`}
      >
        {value}
      </p>
    </div>
  )
}

export function TeamHeader({
  profile,
  elo,
  rank,
  standing,
  recent,
  color,
}: Props) {
  const gap =
    rank !== null && standing
      ? standingsGap(rank, standing.leagueSequence)
      : null

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
      {/* Team-colour wash, kept faint so the Elo number stays the focus */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(110% 140% at 0% 0%, ${color}2e 0%, transparent 60%)`,
        }}
      />

      {/* Elo sits beside the name from sm up, and drops below it on phones */}
      <div className="relative grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-4 sm:grid-cols-[auto_1fr_auto]">
        <div
          className="grid size-16 shrink-0 place-items-center rounded-2xl sm:size-20"
          style={{
            backgroundColor: `${color}26`,
            boxShadow: `inset 0 0 0 1px ${color}80`,
          }}
        >
          {profile.logo && (
            <Image
              src={profile.logo}
              alt=""
              width={56}
              height={56}
              className="size-11 sm:size-14"
            />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
            {capitalize(profile.division)}
            <Divider orientation="vertical" className="h-3 bg-slate-700" />
            {capitalize(profile.conference)}
          </div>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-100 sm:text-3xl">
            {profile.fullName}
          </h1>
        </div>

        {elo !== null && (
          <div className="col-span-2 flex items-end gap-3 sm:col-span-1 sm:block sm:text-right">
            <p className="text-4xl font-extrabold tabular-nums leading-none text-white sm:text-5xl">
              {elo.toFixed(0)}
            </p>
            <div className="flex items-center gap-1.5 pb-0.5 sm:mt-1.5 sm:justify-end sm:pb-0">
              <span className="text-xs text-slate-400">
                {rank !== null ? `${ordinal(rank)} by Elo` : 'Elo'}
              </span>
              {gap !== null && <GapChip gap={gap} />}
            </div>
          </div>
        )}
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-x-4 gap-y-3 border-t border-slate-800 pt-4 sm:grid-cols-6">
        {standing && (
          <>
            <Fact
              label="Record"
              value={`${standing.wins}-${standing.losses}-${standing.otLosses}`}
            />
            <Fact label="Points" value={String(standing.points)} />
            <Fact label="League" value={ordinal(standing.leagueSequence)} />
            <Fact label="Division" value={ordinal(standing.divisionSequence)} />
            <Fact
              label="Streak"
              value={
                standing.streakCode && standing.streakCount
                  ? `${standing.streakCode}${standing.streakCount}`
                  : '—'
              }
            />
          </>
        )}
        {recent.games > 0 && (
          <Fact
            label={`Elo, last ${recent.games}`}
            value={formatChange(recent.change)}
            valueClassName={
              recent.change > 0
                ? 'text-emerald-400'
                : recent.change < 0
                  ? 'text-rose-400'
                  : 'text-slate-200'
            }
          />
        )}
      </div>
    </section>
  )
}
