import { Database } from '@/lib/db'
import type { TeamGame, TeamSeasonHistory } from '@/lib/teamProfile'
import { TeamModel } from '@/models/team'
import { Conference, Division, TeamSeasonGame } from '@/types/team'
import { cache } from 'react'

export interface TeamProfile {
  triCode: string
  fullName: string
  logo: string | null
  conference: Conference
  division: Division
  currentElo: number | null
  // Oldest first
  seasons: TeamSeasonHistory[]
}

// Games stored before scheduleDate existed fall back to their UTC day,
// as the track record does
function toTeamGame(g: TeamSeasonGame): TeamGame {
  return {
    gameId: g.gameId,
    scheduleDate:
      g.scheduleDate ?? new Date(g.gameDate).toISOString().slice(0, 10),
    opponent: g.opponent,
    isHome: g.isHome,
    eloBefore: g.eloBefore,
    eloAfter: g.outcome?.eloAfter ?? null,
    eloChange: g.outcome?.eloChange ?? null,
    won: g.outcome?.actualWin ?? null,
    goalsFor: g.outcome?.score?.team ?? null,
    goalsAgainst: g.outcome?.score?.opponent ?? null,
    winProbability: g.prediction?.winProbability ?? null,
    predictedWin: g.prediction?.predictedWin ?? null,
  }
}

// Plain values only (no Mongo documents, ObjectIds or Dates), so everything
// can be passed straight to client components. Cached per request, so the
// page and its metadata share one read.
export const getTeamProfile = cache(async function getTeamProfile(
  abbrev: string
): Promise<TeamProfile | null> {
  await Database.getInstance().connect()
  const team = await TeamModel.findOne({ triCode: abbrev }).lean()
  if (!team) return null

  const seasons = [...team.seasons]
    .sort((a, b) => a.season - b.season)
    .map((s) => ({
      season: s.season,
      startElo: s.startElo,
      games: [...s.games]
        .sort(
          (a, b) =>
            new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime()
        )
        .map(toTeamGame),
    }))

  return {
    triCode: team.triCode,
    fullName: team.fullName,
    logo: team.logo ?? null,
    conference: team.conference,
    division: team.division,
    currentElo: team.currentElo ?? null,
    seasons,
  }
})
