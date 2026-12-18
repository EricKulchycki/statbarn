'use client'

import type { CalibrationBucket } from '@/lib/modelBacktest'
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { formatPct } from './presentation'

interface Props {
  buckets: CalibrationBucket[]
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: CalibrationBucket }[]
}

function CalibrationTooltip({ active, payload }: TooltipProps) {
  const bucket = payload?.[0]?.payload
  if (!active || !bucket) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs">
      <p className="mb-1 font-semibold text-slate-200">
        {formatPct(bucket.range[0], 0)}–{formatPct(bucket.range[1], 0)} picks
      </p>
      <p className="text-slate-300">
        Said <span className="tabular-nums">{formatPct(bucket.predicted)}</span>
        , won{' '}
        <span className="font-bold tabular-nums">
          {formatPct(bucket.actual)}
        </span>
      </p>
      <p className="text-slate-500">{bucket.games} games</p>
    </div>
  )
}

// Each dot is a confidence bucket; dots on the diagonal are perfectly calibrated
export function CalibrationChart({ buckets }: Props) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ScatterChart margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid stroke="#1e293b" />
        <XAxis
          type="number"
          dataKey="predicted"
          name="Predicted"
          domain={[0.5, 1]}
          tickFormatter={(v: number) => formatPct(v, 0)}
          stroke="#64748b"
          fontSize={11}
        />
        <YAxis
          type="number"
          dataKey="actual"
          name="Actual"
          domain={[0.3, 1]}
          tickFormatter={(v: number) => formatPct(v, 0)}
          stroke="#64748b"
          fontSize={11}
          allowDataOverflow
        />
        <ZAxis type="number" dataKey="games" range={[40, 400]} />
        <ReferenceLine
          segment={[
            { x: 0.5, y: 0.5 },
            { x: 1, y: 1 },
          ]}
          stroke="#475569"
          strokeDasharray="4 4"
        />
        <Tooltip content={<CalibrationTooltip />} />
        <Scatter
          data={buckets}
          fill="#34d399"
          fillOpacity={0.8}
          isAnimationActive={false}
        />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
