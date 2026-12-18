'use client'

import { cn } from '@heroui/react'
import {
  PickRecord,
  RecordScope,
  TeamRecord,
  WinLoss,
  winRate,
} from '@/lib/pickRecord'
import Image from 'next/image'
import { useState } from 'react'
import {
  barHeight,
  formatRate,
  formatRecord,
  SCOPE_TABS,
  teamLogo,
  verdict,
  VerdictTone,
  weekLabel,
} from './presentation'

const VERDICT_STYLES: Record<VerdictTone, string> = {
  ahead: 'bg-emerald-500/10 text-emerald-400',
  behind: 'bg-orange-500/10 text-orange-400',
  level: 'bg-slate-800 text-slate-300',
  none: 'bg-slate-800 text-slate-400',
}

const sectionHeading =
  'text-sm font-semibold uppercase tracking-wider text-slate-300'

export function PickRecordPanel({ record }: { record: PickRecord }) {
  const [scope, setScope] = useState<RecordScope>('season')
  const current = record.scopes[scope]
  const { tone, text } = verdict(current)
  const againstRate = winRate(current.against)

  return (
    <div className="space-y-5">
      <section className="space-y-5 rounded-lg border border-slate-700 bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={sectionHeading}>You vs the model</h2>
          <div
            role="tablist"
            aria-label="Range"
            className="flex gap-0.5 rounded-md bg-slate-950 p-0.5"
          >
            {SCOPE_TABS.map((tab) => (
              <button
                key={tab.scope}
                type="button"
                role="tab"
                aria-selected={scope === tab.scope}
                onClick={() => setScope(tab.scope)}
                className={cn(
                  'min-h-9 rounded px-2.5 text-xs font-semibold transition-colors',
                  scope === tab.scope
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <RateCard label="You" record={current.you} highlight />
          <RateCard label="Model" record={current.model} />
        </div>

        <p
          className={cn(
            'rounded-lg px-3 py-2.5 text-sm font-semibold',
            VERDICT_STYLES[tone]
          )}
        >
          {text}
        </p>

        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-slate-300">
              When you went against it
            </h3>
            <span className="text-lg font-semibold tabular-nums text-white">
              {formatRecord(current.against)}
            </span>
          </div>
          {againstRate === null ? (
            <p className="text-xs text-slate-400">
              You haven&apos;t picked against the model in this range.
            </p>
          ) : (
            <>
              <div
                role="img"
                aria-label={`You were right in ${current.against.wins} and the model in ${current.against.losses}`}
                className="flex h-2 gap-0.5 overflow-hidden rounded"
              >
                <span
                  className="bg-emerald-400"
                  style={{ width: `${againstRate * 100}%` }}
                />
                <span className="flex-1 bg-orange-400" />
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>You were right</span>
                <span>Model was right</span>
              </div>
            </>
          )}
        </div>

        <WeeklyChart weeks={record.weeks} />
      </section>

      <section className="rounded-lg border border-slate-700 bg-slate-900 p-5">
        <h2 className={cn(sectionHeading, 'mb-3')}>Your teams</h2>
        {record.bestTeams.length + record.toughestTeams.length === 0 ? (
          <p className="text-xs text-slate-400">
            Teams show up once you&apos;ve picked 3 of their games.
          </p>
        ) : (
          <ul className="space-y-2">
            {record.bestTeams.map((team) => (
              <TeamRow key={team.team} kind="Best" team={team} />
            ))}
            {record.toughestTeams.map((team) => (
              <TeamRow key={team.team} kind="Toughest" team={team} />
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-slate-400">
          Your record on games involving each team.
        </p>
      </section>
    </div>
  )
}

function RateCard({
  label,
  record,
  highlight = false,
}: {
  label: string
  record: WinLoss
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-lg border bg-slate-950 p-3.5',
        highlight ? 'border-slate-500' : 'border-slate-800'
      )}
    >
      <div className="text-xs text-slate-400">{label}</div>
      <div
        className={cn(
          'text-4xl font-bold tabular-nums leading-tight',
          highlight ? 'text-white' : 'text-slate-300'
        )}
      >
        {formatRate(record)}
      </div>
      <div className="text-sm tabular-nums text-slate-400">
        {formatRecord(record)}
      </div>
    </div>
  )
}

function WeeklyChart({ weeks }: { weeks: PickRecord['weeks'] }) {
  const summary = weeks
    .map((w) =>
      w.you === null
        ? `${weekLabel(w.weekStart)}: no scored picks`
        : `${weekLabel(w.weekStart)}: you ${barHeight(w.you)}%, model ${barHeight(w.model)}%`
    )
    .join('; ')

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-semibold text-slate-300">
          Accuracy by week
        </h3>
        <span className="flex gap-3 text-xs text-slate-400" aria-hidden="true">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-slate-100" />
            You
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-slate-600" />
            Model
          </span>
        </span>
      </div>
      <div
        role="img"
        aria-label={`Accuracy by week. ${summary}`}
        className="grid h-32 grid-cols-4 items-end gap-3 border-b border-slate-700 pb-0.5"
      >
        {weeks.map((w) => (
          <div
            key={w.weekStart}
            className="flex h-full items-end justify-center gap-1"
          >
            <span
              className="w-4 rounded-t-sm bg-slate-100"
              style={{ height: `${barHeight(w.you)}%` }}
            />
            <span
              className="w-4 rounded-t-sm bg-slate-600"
              style={{ height: `${barHeight(w.model)}%` }}
            />
          </div>
        ))}
      </div>
      <div
        className="grid grid-cols-4 gap-3 text-center text-xs text-slate-400"
        aria-hidden="true"
      >
        {weeks.map((w) => (
          <div key={w.weekStart}>
            <div className="font-semibold text-slate-100">
              {w.you === null ? '–' : `${barHeight(w.you)}%`}
            </div>
            {weekLabel(w.weekStart)}
          </div>
        ))}
      </div>
    </div>
  )
}

function TeamRow({
  kind,
  team,
}: {
  kind: 'Best' | 'Toughest'
  team: TeamRecord
}) {
  return (
    <li className="flex min-h-8 items-center gap-2.5">
      <span className="w-20 text-xs text-slate-400">{kind}</span>
      <Image
        src={teamLogo(team.team)}
        alt=""
        width={24}
        height={24}
        className="size-6 shrink-0 object-contain"
      />
      <span className="font-semibold text-white">{team.team}</span>
      <span
        className={cn(
          'ml-auto text-lg font-semibold tabular-nums',
          kind === 'Best' ? 'text-emerald-400' : 'text-orange-400'
        )}
      >
        {formatRecord(team)}
      </span>
    </li>
  )
}
