import {
  accuracyTone,
  formatPct,
  formatScore,
} from '@/components/TrackRecord/presentation'
import { Card } from '@/components/ui/Card'
import {
  MIN_SAMPLE,
  sampledAccuracy,
  type TeamCallRecord,
} from '@/lib/teamProfile'
import type { RecordSummary } from '@/lib/trackRecord'
import { cn } from '@heroui/react'
import { RunningAccuracyChart } from './RunningAccuracyChart.client'

interface Props {
  record: TeamCallRecord
  teamName: string
  seasonLabel: string
  color: string
}

function rightOf(summary: RecordSummary): string {
  return `${summary.correct} of ${summary.games} right`
}

function Stat({
  label,
  summary,
  detail,
}: {
  label: string
  summary: RecordSummary
  detail?: string
}) {
  const accuracy = sampledAccuracy(summary)
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <p
        className={cn(
          'mt-0.5 text-2xl font-bold tabular-nums',
          accuracyTone(accuracy)
        )}
      >
        {formatPct(accuracy, 0)}
      </p>
      <p className="text-xs text-slate-500">{detail ?? rightOf(summary)}</p>
    </div>
  )
}

export function CallRecord({ record, teamName, seasonLabel, color }: Props) {
  const { overall, league, pickedFor, pickedAgainst, tiers, running } = record
  const enough = overall.games >= MIN_SAMPLE

  return (
    <Card
      title="How we've called them"
      subtitle={`${seasonLabel} season, ${overall.games} ${overall.games === 1 ? 'game' : 'games'}`}
      info={`Our pre-game predictions in ${teamName} games, graded against the result. Figures show "—" until there are ${MIN_SAMPLE} games to go on.`}
    >
      {overall.games === 0 ? (
        <p className="text-sm text-slate-500">
          No settled predictions this season yet.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <Stat
              label="Accuracy"
              summary={overall}
              detail={`League ${formatPct(league.accuracy, 0)}`}
            />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">
                Brier
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-200">
                {enough ? formatScore(overall.brier) : '—'}
              </p>
              <p className="text-xs text-slate-500">
                League {formatScore(league.brier)}
              </p>
            </div>
            <Stat label="When we picked them" summary={pickedFor} />
            <Stat label="When we picked against" summary={pickedAgainst} />
          </div>

          <div>
            <p className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">
              Running accuracy
            </p>
            {running.length > 0 ? (
              <RunningAccuracyChart
                points={running}
                leagueAccuracy={league.accuracy}
                color={color}
                teamName={teamName}
              />
            ) : (
              <p className="text-xs text-slate-500">
                Starts after {MIN_SAMPLE} games.
              </p>
            )}
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-1.5 font-medium">Confidence</th>
                <th className="py-1.5 text-right font-medium">Games</th>
                <th className="py-1.5 text-right font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map(({ tier, range, summary }) => {
                const accuracy = sampledAccuracy(summary)
                return (
                  <tr
                    key={tier}
                    className="border-b border-slate-800/60 last:border-0"
                  >
                    <td className="py-1.5">
                      <span className="text-slate-200">{tier}</span>{' '}
                      <span className="text-xs text-slate-500">
                        {formatPct(range[0], 0)}–{formatPct(range[1], 0)}
                      </span>
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-slate-400">
                      {summary.games}
                    </td>
                    <td
                      className={cn(
                        'py-1.5 text-right font-semibold tabular-nums',
                        accuracyTone(accuracy)
                      )}
                    >
                      {formatPct(accuracy, 0)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
