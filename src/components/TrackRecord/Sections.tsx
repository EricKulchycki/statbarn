import { InfoTooltip } from '@/components/InfoTooltip'
import type {
  FactorImpact,
  Miss,
  RecordSummary,
  TrackRecord,
} from '@/lib/trackRecord'
import { Team } from '@/types/team'
import { cn } from '@heroui/react'
import Image from 'next/image'
import { AccuracyTrendChart } from './AccuracyTrendChart.client'
import { CalibrationChart } from './CalibrationChart.client'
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
} from './presentation'

export const DEFINITIONS = {
  brier:
    'Average squared gap between our win probability and what happened. Lower is better; always guessing 50% scores 0.250.',
  brierSkill:
    'How much better our Brier score is than always guessing 50%. 0% means no better than a coin flip.',
  logLoss:
    'Like Brier, but punishes confident misses much harder. Lower is better; always guessing 50% scores 0.693.',
  confidence:
    'Average win probability we gave the team we picked, compared with how often those picks won.',
  calibration:
    'Picks grouped by confidence. Dots on the dashed line mean that when we said 65%, the favourite won about 65% of the time.',
  factor:
    'Games where a situational factor (such as a back-to-back) changed our probability, scored with and without it.',
}

// ---- Building blocks ----

export function Card({
  title,
  info,
  subtitle,
  children,
  className,
}: {
  title: string
  info?: string
  subtitle?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5',
        className
      )}
    >
      <div className="mb-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            {title}
          </h2>
          {info && <InfoTooltip content={info} />}
        </div>
        {subtitle && (
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        )}
      </div>
      {children}
    </section>
  )
}

function StatTile({
  label,
  value,
  detail,
  info,
  valueClassName,
}: {
  label: string
  value: string
  detail?: string
  info?: string
  valueClassName?: string
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center gap-1.5">
        <span className="text-xs uppercase tracking-wide text-slate-500">
          {label}
        </span>
        {info && <InfoTooltip content={info} />}
      </div>
      <p
        className={cn(
          'mt-1 text-2xl font-bold tabular-nums text-white',
          valueClassName
        )}
      >
        {value}
      </p>
      {detail && <p className="mt-0.5 text-xs text-slate-400">{detail}</p>}
    </div>
  )
}

interface SummaryRow {
  key: string
  label: React.ReactNode
  detail?: string
  summary: RecordSummary
}

// Shared table for every "record by X" breakdown
function SummaryTable({
  rows,
  labelHeader,
  showConfidence = false,
}: {
  rows: SummaryRow[]
  labelHeader: string
  showConfidence?: boolean
}) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[22rem] text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="px-4 py-2 font-medium sm:pl-0">{labelHeader}</th>
            <th className="px-2 py-2 text-right font-medium">Games</th>
            <th className="px-2 py-2 text-right font-medium">Record</th>
            <th className="px-2 py-2 text-right font-medium">Acc</th>
            {showConfidence && (
              <th className="px-2 py-2 text-right font-medium">Said</th>
            )}
            <th className="px-4 py-2 text-right font-medium sm:pr-0">Brier</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, detail, summary }) => (
            <tr
              key={key}
              className="border-b border-slate-800/60 last:border-0"
            >
              <td className="px-4 py-2 sm:pl-0">
                <div className="text-slate-200">{label}</div>
                {detail && (
                  <div className="text-xs text-slate-500">{detail}</div>
                )}
              </td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-400">
                {summary.games}
              </td>
              <td className="px-2 py-2 text-right tabular-nums text-slate-300">
                {formatRecord(summary)}
              </td>
              <td
                className={cn(
                  'px-2 py-2 text-right font-semibold tabular-nums',
                  accuracyTone(summary.accuracy)
                )}
              >
                {formatPct(summary.accuracy)}
              </td>
              {showConfidence && (
                <td className="px-2 py-2 text-right tabular-nums text-slate-400">
                  {formatPct(summary.avgConfidence)}
                </td>
              )}
              <td className="px-4 py-2 text-right tabular-nums text-slate-400 sm:pr-0">
                {formatScore(summary.brier)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TeamLogo({ team, triCode }: { team?: Team; triCode: string }) {
  if (!team?.logo) return null
  return (
    <Image
      src={team.logo}
      alt={triCode}
      width={20}
      height={20}
      className="size-5 shrink-0 rounded-full bg-white/5 object-contain"
    />
  )
}

// ---- Sections ----

export function Headline({ record }: { record: TrackRecord }) {
  const { overall, brierSkill } = record
  const gap = confidenceGap(overall)
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile
        label="Accuracy"
        value={formatPct(overall.accuracy)}
        detail={`${formatRecord(overall)} in ${overall.games} games`}
        valueClassName={accuracyTone(overall.accuracy)}
      />
      <StatTile
        label="Brier score"
        value={formatScore(overall.brier)}
        detail={describeBrierSkill(brierSkill)}
        info={DEFINITIONS.brier}
      />
      <StatTile
        label="Log loss"
        value={formatScore(overall.logLoss)}
        detail="Coin flip scores 0.693"
        info={DEFINITIONS.logLoss}
      />
      <StatTile
        label="Confidence"
        value={formatPct(overall.avgConfidence)}
        detail={`${describeConfidenceGap(gap)} (${formatPoints(gap)})`}
        info={DEFINITIONS.confidence}
      />
    </div>
  )
}

export function Baselines({ record }: { record: TrackRecord }) {
  const { overall, baselines } = record
  const rows = [
    {
      label: 'Statbarn',
      accuracy: overall.accuracy,
      brier: overall.brier,
      highlight: true,
    },
    {
      label: 'Always pick the home team',
      accuracy: baselines.homeWinRate,
      brier: null,
      highlight: false,
    },
    {
      label: 'Coin flip',
      accuracy: 0.5,
      brier: baselines.coinFlipBrier,
      highlight: false,
    },
  ]
  const edge =
    overall.accuracy !== null && baselines.homeWinRate !== null
      ? overall.accuracy - baselines.homeWinRate
      : null
  return (
    <Card
      title="Against simple strategies"
      subtitle={
        edge === null
          ? undefined
          : `${formatPoints(edge)} vs always picking the home team`
      }
    >
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.label}
            className={cn(
              'flex items-center justify-between rounded-lg px-3 py-2',
              row.highlight ? 'bg-slate-800/70' : 'bg-slate-900'
            )}
          >
            <span
              className={cn(
                'text-sm',
                row.highlight ? 'font-semibold text-white' : 'text-slate-400'
              )}
            >
              {row.label}
            </span>
            <span className="flex items-baseline gap-3 tabular-nums">
              <span
                className={cn(
                  'text-sm font-semibold',
                  row.highlight ? accuracyTone(row.accuracy) : 'text-slate-300'
                )}
              >
                {formatPct(row.accuracy)}
              </span>
              <span className="w-12 text-right text-xs text-slate-500">
                {formatScore(row.brier)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-right text-[11px] text-slate-600">
        Accuracy · Brier
      </p>
    </Card>
  )
}

export function Windows({
  record,
  asOf,
}: {
  record: TrackRecord
  asOf: string
}) {
  return (
    <Card title="Recent form" subtitle={`Through ${formatDay(asOf)}`}>
      <div className="grid grid-cols-3 gap-2">
        {record.windows.map(({ label, summary }) => (
          <div key={label} className="rounded-lg bg-slate-900 px-3 py-2">
            <p className="text-xs text-slate-500">{label}</p>
            <p
              className={cn(
                'text-lg font-bold tabular-nums',
                accuracyTone(summary.accuracy)
              )}
            >
              {formatPct(summary.accuracy)}
            </p>
            <p className="text-xs tabular-nums text-slate-400">
              {summary.games > 0 ? formatRecord(summary) : 'No games'}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function Trend({ record }: { record: TrackRecord }) {
  return (
    <Card
      title="Season accuracy over time"
      subtitle="Season-to-date accuracy after each game day"
    >
      {record.cumulative.length > 1 ? (
        <AccuracyTrendChart
          points={record.cumulative}
          homeWinRate={record.baselines.homeWinRate}
        />
      ) : (
        <p className="text-sm text-slate-500">Not enough game days yet.</p>
      )}
    </Card>
  )
}

export function Confidence({ record }: { record: TrackRecord }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title="By confidence"
        subtitle="Grouped by the win probability we gave our pick"
      >
        <SummaryTable
          labelHeader="Tier"
          showConfidence
          rows={record.tiers.map(({ tier, range, summary }) => ({
            key: tier,
            label: tier,
            detail: `${formatPct(range[0], 0)}–${formatPct(range[1], 0)}`,
            summary,
          }))}
        />
      </Card>
      <Card
        title="Calibration"
        info={DEFINITIONS.calibration}
        subtitle="Said vs won, by confidence bucket"
      >
        {record.calibration.length > 0 ? (
          <CalibrationChart buckets={record.calibration} />
        ) : (
          <p className="text-sm text-slate-500">No settled games yet.</p>
        )}
      </Card>
    </div>
  )
}

export function Versions({ record }: { record: TrackRecord }) {
  return (
    <Card title="By model version" subtitle="Which model made each prediction">
      <SummaryTable
        labelHeader="Version"
        showConfidence
        rows={record.versions.map(
          ({ version, firstDate, lastDate, summary }) => ({
            key: version,
            label: version,
            detail: `${formatDay(firstDate)} – ${formatDay(lastDate)}`,
            summary,
          })
        )}
      />
    </Card>
  )
}

export function Months({ record }: { record: TrackRecord }) {
  return (
    <Card title="By month">
      <SummaryTable
        labelHeader="Month"
        rows={record.months.map(({ month, summary }) => ({
          key: month,
          label: formatMonth(month),
          summary,
        }))}
      />
    </Card>
  )
}

export function Splits({ record }: { record: TrackRecord }) {
  const { streaks, sides, margins } = record
  const current = streaks.current
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title="Streaks">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-400">Current</dt>
            <dd
              className={cn(
                'font-semibold tabular-nums',
                current?.kind === 'correct'
                  ? 'text-emerald-400'
                  : current
                    ? 'text-red-400'
                    : 'text-slate-500'
              )}
            >
              {current
                ? `${current.length} ${current.kind === 'correct' ? 'right' : 'wrong'}`
                : '—'}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Longest right</dt>
            <dd className="font-semibold tabular-nums text-slate-200">
              {streaks.longestCorrect}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-400">Longest wrong</dt>
            <dd className="font-semibold tabular-nums text-slate-200">
              {streaks.longestWrong}
            </dd>
          </div>
        </dl>
      </Card>
      <Card title="Home vs away picks">
        <SummaryTable
          labelHeader="Picked"
          rows={[
            { key: 'home', label: 'Home team', summary: sides.pickedHome },
            { key: 'away', label: 'Away team', summary: sides.pickedAway },
          ]}
        />
      </Card>
      <Card title="By final margin">
        <SummaryTable
          labelHeader="Margin"
          rows={margins.map(({ label, summary }) => ({
            key: label,
            label,
            summary,
          }))}
        />
      </Card>
    </div>
  )
}

export function FactorImpactCard({ impact }: { impact: FactorImpact }) {
  return (
    <Card
      title="Situational factors"
      info={DEFINITIONS.factor}
      subtitle={`${impact.games} games adjusted`}
    >
      <SummaryTable
        labelHeader="Probability"
        rows={[
          { key: 'adjusted', label: 'With factors', summary: impact.adjusted },
          { key: 'base', label: 'Without factors', summary: impact.base },
        ]}
      />
    </Card>
  )
}

export function BiggestMisses({
  misses,
  teams,
}: {
  misses: Miss[]
  teams: Team[]
}) {
  const findTeam = (triCode: string) => teams.find((t) => t.triCode === triCode)
  return (
    <Card title="Biggest misses" subtitle="Our most confident wrong picks">
      {misses.length === 0 ? (
        <p className="text-sm text-slate-500">No misses yet.</p>
      ) : (
        <ul className="divide-y divide-slate-800/60">
          {misses.map((miss) => (
            <li
              key={miss.gameId}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <TeamLogo team={findTeam(miss.winner)} triCode={miss.winner} />
                <span className="truncate text-sm text-slate-200">
                  {miss.winner} {miss.winnerScore}–{miss.loserScore}{' '}
                  {miss.loser}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs text-slate-400">
                  Picked {miss.pickedTeam} at{' '}
                  <span className="font-semibold tabular-nums text-red-400">
                    {formatPct(miss.pickProbability, 0)}
                  </span>
                </p>
                <p className="text-[11px] text-slate-600">
                  {formatDay(miss.scheduleDate)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Teams({
  record,
  teams,
}: {
  record: TrackRecord
  teams: Team[]
}) {
  return (
    <Card
      title="By team"
      subtitle="Every game a team played, best predicted first"
    >
      <SummaryTable
        labelHeader="Team"
        rows={record.teams.map(({ triCode, summary }) => {
          const team = teams.find((t) => t.triCode === triCode)
          return {
            key: triCode,
            label: (
              <span className="flex items-center gap-2">
                <TeamLogo team={team} triCode={triCode} />
                {triCode}
              </span>
            ),
            summary,
          }
        })}
      />
    </Card>
  )
}
