'use client'

import { formatDay } from '@/components/TrackRecord/presentation'
import { Card } from '@/components/ui/Card'
import { wasCalledCorrectly, type TeamGame } from '@/lib/teamProfile'
import { teamPagePath } from '@/utils/team'
import { CheckIcon, XMarkIcon } from '@heroicons/react/16/solid'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { TeamTabs } from './TeamTabs.client'

// Rows shown before "Show all"
const PREVIEW_ROWS = 15

type Venue = 'all' | 'home' | 'away'

const VENUES: { key: Venue; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'home', label: 'Home' },
  { key: 'away', label: 'Away' },
]

export interface GameLogSeason {
  season: string
  label: string
  // Only the current season has real stored predictions (see
  // docs/TEAM_PAGE_PLAN.md, D1), so older seasons hide the column
  showPredictions: boolean
  games: TeamGame[]
}

interface Props {
  seasons: GameLogSeason[]
  teamName: string
  logos: Record<string, string>
  color: string
}

function signed(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(1)}`
}

function CallCell({ game }: { game: TeamGame }) {
  if (game.winProbability === null) {
    return <span className="text-slate-600">—</span>
  }
  const correct = wasCalledCorrectly(game)
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <span className="tabular-nums text-slate-300">
        {Math.round(game.winProbability * 100)}%
      </span>
      {correct === true && (
        <CheckIcon className="size-4 text-emerald-400" aria-label="Called it" />
      )}
      {correct === false && (
        <XMarkIcon className="size-4 text-rose-400" aria-label="Missed" />
      )}
      {correct === null && <span className="size-4" />}
    </span>
  )
}

export function GameLog({ seasons, teamName, logos, color }: Props) {
  const [selected, setSelected] = useState(seasons[seasons.length - 1]?.season)
  const [venue, setVenue] = useState<Venue>('all')
  const [showAll, setShowAll] = useState(false)

  const current = seasons.find((s) => s.season === selected)
  if (!current) return null

  const games = current.games
    .filter((g) => venue === 'all' || g.isHome === (venue === 'home'))
    .reverse()
  const visible = showAll ? games : games.slice(0, PREVIEW_ROWS)

  return (
    <Card
      title="Game log"
      subtitle={`${games.length} ${games.length === 1 ? 'game' : 'games'}`}
      info={
        current.showPredictions
          ? `"Our call" is our pre-game win probability for ${teamName}. A tick means whoever we favoured won.`
          : undefined
      }
      action={
        <div className="flex flex-wrap items-center gap-4">
          <TeamTabs
            items={VENUES}
            selected={venue}
            onChange={setVenue}
            color={color}
            ariaLabel="Home or away"
          />
          <TeamTabs
            items={seasons.map((s) => ({ key: s.season, label: s.label }))}
            selected={current.season}
            onChange={setSelected}
            color={color}
            ariaLabel="Season"
          />
        </div>
      }
    >
      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-[10px] uppercase tracking-wider text-slate-500">
              {/* On phones the date moves under the opponent to save width */}
              <th className="hidden py-2 pr-2 font-medium sm:table-cell">
                Date
              </th>
              <th className="py-2 pl-4 pr-2 font-medium sm:pl-2">Opponent</th>
              <th className="px-2 py-2 font-medium">Result</th>
              {current.showPredictions && (
                <th className="px-2 py-2 text-right font-medium">Our call</th>
              )}
              <th className="px-4 py-2 text-right font-medium sm:pr-0">Elo</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((game) => (
              <tr
                key={game.gameId}
                className="border-b border-slate-800/60 last:border-0"
              >
                <td className="hidden whitespace-nowrap py-2 pr-2 text-slate-400 sm:table-cell">
                  {formatDay(game.scheduleDate)}
                </td>
                <td className="py-2 pl-4 pr-2 sm:pl-2">
                  <Link
                    href={teamPagePath(game.opponent)}
                    className="inline-flex items-center gap-2 text-slate-200 hover:text-white"
                  >
                    <span className="w-4 text-xs text-slate-500">
                      {game.isHome ? 'vs' : '@'}
                    </span>
                    {logos[game.opponent] && (
                      <Image
                        src={logos[game.opponent]}
                        alt=""
                        width={20}
                        height={20}
                        className="size-5 rounded-full bg-white/5 object-contain"
                      />
                    )}
                    <span>
                      {game.opponent}
                      <span className="block whitespace-nowrap text-[11px] text-slate-500 sm:hidden">
                        {formatDay(game.scheduleDate)}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="whitespace-nowrap px-2 py-2 tabular-nums">
                  {game.won === null ? (
                    <span className="text-slate-500">Pending</span>
                  ) : (
                    <>
                      <span
                        className={
                          game.won
                            ? 'font-semibold text-emerald-400'
                            : 'font-semibold text-rose-400'
                        }
                      >
                        {game.won ? 'W' : 'L'}
                      </span>{' '}
                      <span className="text-slate-300">
                        {game.goalsFor}–{game.goalsAgainst}
                      </span>
                    </>
                  )}
                </td>
                {current.showPredictions && (
                  <td className="px-2 py-2 text-right">
                    <CallCell game={game} />
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums sm:pr-0">
                  {game.eloAfter === null ? (
                    <span className="text-slate-600">—</span>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-100">
                        {game.eloAfter.toFixed(0)}
                      </span>{' '}
                      {game.eloChange !== null && (
                        <span
                          className={`hidden text-xs sm:inline ${
                            game.eloChange >= 0
                              ? 'text-emerald-400/80'
                              : 'text-rose-400/80'
                          }`}
                        >
                          {signed(game.eloChange)}
                        </span>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {games.length > PREVIEW_ROWS && (
        <button
          type="button"
          onClick={() => setShowAll((s) => !s)}
          aria-expanded={showAll}
          className="mt-3 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200"
        >
          {showAll ? 'Show less' : `Show all ${games.length} games`}
        </button>
      )}
    </Card>
  )
}
