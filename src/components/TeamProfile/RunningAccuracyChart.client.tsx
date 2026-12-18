'use client'

import { formatPct } from '@/components/TrackRecord/presentation'
import type { CumulativePoint } from '@/lib/trackRecord'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ACCENT } from './colors'

interface Props {
  points: CumulativePoint[]
  leagueAccuracy: number | null
  // Short name for the legend, e.g. "WSH"
  teamName: string
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: CumulativePoint }[]
}

function RunningTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs">
      <p className="font-semibold text-slate-200">After {point.games} games</p>
      <p className="text-slate-300">
        <span className="font-bold tabular-nums">
          {formatPct(point.accuracy)}
        </span>{' '}
        <span className="text-slate-500">
          ({Math.round(point.accuracy * point.games)} of {point.games} right)
        </span>
      </p>
    </div>
  )
}

export function RunningAccuracyChart({
  points,
  leagueAccuracy,
  teamName,
}: Props) {
  // Keep the league line in view and leave a little headroom
  const values = points.map((p) => p.accuracy)
  if (leagueAccuracy !== null) values.push(leagueAccuracy)
  const low = Math.max(0, Math.floor((Math.min(...values) - 0.05) * 10) / 10)
  const high = Math.min(1, Math.ceil((Math.max(...values) + 0.05) * 10) / 10)

  return (
    <>
      <ResponsiveContainer width="100%" height={160}>
        <LineChart
          data={points}
          margin={{ top: 8, right: 8, bottom: 0, left: -18 }}
        >
          <CartesianGrid stroke="#1e293b" vertical={false} />
          <XAxis
            dataKey="games"
            stroke="#64748b"
            fontSize={11}
            minTickGap={24}
          />
          <YAxis
            domain={[low, high]}
            tickFormatter={(v: number) => formatPct(v, 0)}
            stroke="#64748b"
            fontSize={11}
          />
          <Tooltip content={<RunningTooltip />} />
          {leagueAccuracy !== null && (
            <ReferenceLine
              y={leagueAccuracy}
              stroke="#64748b"
              strokeDasharray="4 4"
            />
          )}
          <Line
            type="monotone"
            dataKey="accuracy"
            stroke={ACCENT}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      {/* Legend below the chart, so no label sits on top of the line */}
      <div className="mt-1 flex items-center gap-4 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span
            className="h-0.5 w-4 rounded-full"
            style={{ backgroundColor: ACCENT }}
          />
          {teamName}
        </span>
        {leagueAccuracy !== null && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed border-slate-500" />
            League {formatPct(leagueAccuracy, 0)}
          </span>
        )}
      </div>
    </>
  )
}
