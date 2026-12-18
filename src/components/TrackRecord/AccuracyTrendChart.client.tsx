'use client'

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
import { formatDay, formatPct, formatScore } from './presentation'

interface Props {
  points: CumulativePoint[]
  // Accuracy of always picking the home team, drawn as a reference line
  homeWinRate: number | null
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: CumulativePoint }[]
}

function TrendTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs">
      <p className="mb-1 font-semibold text-slate-200">
        {formatDay(point.date)}
      </p>
      <p className="text-slate-300">
        Accuracy{' '}
        <span className="font-bold tabular-nums">
          {formatPct(point.accuracy)}
        </span>
      </p>
      <p className="text-slate-400">
        Brier <span className="tabular-nums">{formatScore(point.brier)}</span>
      </p>
      <p className="text-slate-500">{point.games} games</p>
    </div>
  )
}

export function AccuracyTrendChart({ points, homeWinRate }: Props) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart
        data={points}
        margin={{ top: 8, right: 8, bottom: 0, left: -12 }}
      >
        <CartesianGrid stroke="#1e293b" vertical={false} />
        <XAxis
          dataKey="date"
          tickFormatter={formatDay}
          stroke="#64748b"
          fontSize={11}
          minTickGap={32}
        />
        <YAxis
          domain={[0.4, 0.7]}
          tickFormatter={(v: number) => formatPct(v, 0)}
          stroke="#64748b"
          fontSize={11}
          allowDataOverflow
        />
        <Tooltip content={<TrendTooltip />} />
        <ReferenceLine y={0.5} stroke="#475569" strokeDasharray="4 4" />
        {homeWinRate !== null && (
          <ReferenceLine
            y={homeWinRate}
            stroke="#f59e0b"
            strokeDasharray="2 4"
            label={{
              value: 'Always home',
              position: 'insideBottomRight',
              fill: '#f59e0b',
              fontSize: 10,
            }}
          />
        )}
        <Line
          type="monotone"
          dataKey="accuracy"
          stroke="#34d399"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
