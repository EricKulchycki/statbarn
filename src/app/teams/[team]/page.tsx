import { CallRecord } from '@/components/TeamProfile/CallRecord'
import { EloJourney } from '@/components/TeamProfile/EloJourney.client'
import { GameLog } from '@/components/TeamProfile/GameLog.client'
import { TeamHeader } from '@/components/TeamProfile/TeamHeader'
import { seasonLabel } from '@/components/TrackRecord/presentation'
import { FALLBACK_TEAM_COLORS, TEAM_COLORS } from '@/constants/teamColors'
import { getStandings } from '@/data/standings'
import { getTeamProfile } from '@/data/teamProfile'
import { getLatestEloData } from '@/data/teams'
import { getTeams } from '@/data/teamsCache'
import { getCachedTrackRecordGames } from '@/lib/cache'
import {
  buildEloJourney,
  buildTeamCallRecord,
  eloRank,
  isSettled,
  recentEloChange,
} from '@/lib/teamProfile'
import { getCurrentNHLSeason } from '@/utils/currentSeason'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

interface Props {
  params: Promise<{ team: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { team } = await params
  const profile = await getTeamProfile(team.toUpperCase())
  return {
    title: profile
      ? `${profile.fullName} | Stat Barn`
      : 'Team not found | Stat Barn',
  }
}

export default async function TeamPage({ params }: Props) {
  const { team } = await params
  const abbrev = team.toUpperCase()
  const currentSeason = Number(getCurrentNHLSeason())

  const [profile, elos, standings, track, teams] = await Promise.all([
    getTeamProfile(abbrev),
    getLatestEloData(),
    getStandings(),
    getCachedTrackRecordGames(currentSeason),
    getTeams(),
  ])
  if (!profile) notFound()

  const color = TEAM_COLORS[abbrev] ?? FALLBACK_TEAM_COLORS.home
  const thisSeason = profile.seasons.find((s) => s.season === currentSeason)
  const logos = Object.fromEntries(
    teams.filter((t) => t.logo).map((t) => [t.triCode, t.logo!])
  )

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <TeamHeader
        profile={profile}
        elo={profile.currentElo}
        rank={eloRank(elos, abbrev)}
        standing={standings.find((s) => s.teamAbbrev.default === abbrev)}
        recent={recentEloChange(thisSeason?.games ?? [])}
        color={color}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <EloJourney
          className="lg:col-span-2"
          color={color}
          seasons={profile.seasons
            .filter((s) => s.games.some(isSettled))
            .map((s) => ({
              season: String(s.season),
              label: seasonLabel(s.season),
              points: buildEloJourney(s),
            }))}
        />
        <CallRecord
          record={buildTeamCallRecord(track.games, abbrev)}
          teamName={profile.fullName}
          seasonLabel={seasonLabel(currentSeason)}
          color={color}
        />
      </div>

      <GameLog
        teamName={profile.fullName}
        logos={logos}
        color={color}
        seasons={profile.seasons
          .filter((s) => s.games.length > 0)
          .map((s) => ({
            season: String(s.season),
            label: seasonLabel(s.season),
            showPredictions: s.season === currentSeason,
            games: s.games,
          }))}
      />
    </div>
  )
}
