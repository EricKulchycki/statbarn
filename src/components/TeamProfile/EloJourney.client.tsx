'use client'

import { formatDay } from '@/components/TrackRecord/presentation'
import { Card } from '@/components/ui/Card'
import type { EloPoint } from '@/lib/teamProfile'
import { cn } from '@heroui/react'
import { useState } from 'react'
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
import { TeamTabs } from './TeamTabs.client'

// League average rating; Elo is zero-sum around it
const LEAGUE_AVERAGE = 1500

export interface EloJourneySeason {
  season: string
  label: string
  points: EloPoint[]
}

interface Props {
  seasons: EloJourneySeason[]
  className?: string
}

function signed(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(1)}`
}

interface TooltipProps {
  active?: boolean
  payload?: { payload: EloPoint }[]
}

function JourneyTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs">
      {point.scheduleDate === null ? (
        <p className="mb-1 font-semibold text-slate-200">Season start</p>
      ) : (
        <>
          <p className="font-semibold text-slate-200">Game {point.game}</p>
          <p className="mb-1 text-slate-500">{formatDay(point.scheduleDate)}</p>
          <p className="text-slate-300">
            {point.isHome ? 'vs' : '@'} {point.opponent}{' '}
            <span className={point.won ? 'text-emerald-400' : 'text-rose-400'}>
              {point.won ? 'W' : 'L'} {point.goalsFor}–{point.goalsAgainst}
            </span>
          </p>
        </>
      )}
      <p className="text-slate-400">
        Elo{' '}
        <span className="font-bold tabular-nums">{point.elo.toFixed(0)}</span>
        {point.eloChange !== null && (
          <span className="tabular-nums"> ({signed(point.eloChange)})</span>
        )}
      </p>
    </div>
  )
}

interface DotProps {
  cx?: number
  cy?: number
  payload?: EloPoint
  index?: number
}

// Green for a win, red for a loss; the season-start point has no dot
function ResultDot({ cx, cy, payload, index }: DotProps) {
  if (cx === undefined || cy === undefined || payload?.won == null) {
    return <g key={index} />
  }
  return (
    <circle
      key={index}
      cx={cx}
      cy={cy}
      r={3.5}
      fill={payload.won ? '#34d399' : '#fb7185'}
      // Softened so the markers don't overpower the line
      fillOpacity={0.75}
      stroke="none"
    />
  )
}

export function EloJourney({ seasons, className }: Props) {
  const [selected, setSelected] = useState(seasons[seasons.length - 1]?.season)
  const current = seasons.find((s) => s.season === selected)

  if (!current) {
    return (
      <Card title="Elo through the season" className={className}>
        <p className="text-sm text-slate-500">No games played yet.</p>
      </Card>
    )
  }

  const { points } = current
  const start = points[0].elo
  const end = points[points.length - 1].elo
  const peak = Math.max(...points.map((p) => p.elo))

  return (
    <Card
      title="Elo through the season"
      info="Rating after each game. Dots show wins (green) and losses (red). The dashed line is the league average of 1500."
      className={cn('flex flex-col', className)}
      action={
        <TeamTabs
          items={seasons.map((s) => ({ key: s.season, label: s.label }))}
          selected={current.season}
          onChange={setSelected}
          ariaLabel="Season"
        />
      }
    >
      <div className="mb-3 flex gap-6 text-xs">
        <p className="text-slate-500">
          Start{' '}
          <span className="font-semibold tabular-nums text-slate-300">
            {start.toFixed(0)}
          </span>
        </p>
        <p className="text-slate-500">
          Peak{' '}
          <span className="font-semibold tabular-nums text-slate-300">
            {peak.toFixed(0)}
          </span>
        </p>
        <p className="text-slate-500">
          {points.length > 1 ? 'Latest' : 'Now'}{' '}
          <span className="font-semibold tabular-nums text-slate-100">
            {end.toFixed(0)}
          </span>
        </p>
      </div>
      {/* Grows to match the card beside it on desktop */}
      <div className="min-h-[260px] flex-1">
        <ResponsiveContainer width="100%" height="100%" minHeight={260}>
          <LineChart
            data={points}
            margin={{ top: 8, right: 8, bottom: 0, left: -12 }}
          >
            <CartesianGrid stroke="#1e293b" vertical={false} />
            <XAxis
              dataKey="game"
              stroke="#64748b"
              fontSize={11}
              minTickGap={24}
            />
            <YAxis
              domain={[
                (min: number) => Math.floor(Math.min(min, LEAGUE_AVERAGE) - 10),
                (max: number) => Math.ceil(Math.max(max, LEAGUE_AVERAGE) + 10),
              ]}
              tickFormatter={(v: number) => v.toFixed(0)}
              stroke="#64748b"
              fontSize={11}
            />
            <Tooltip content={<JourneyTooltip />} />
            <ReferenceLine
              y={LEAGUE_AVERAGE}
              stroke="#475569"
              strokeDasharray="4 4"
            />
            <Line
              type="monotone"
              dataKey="elo"
              stroke={ACCENT}
              strokeWidth={2}
              dot={ResultDot}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
