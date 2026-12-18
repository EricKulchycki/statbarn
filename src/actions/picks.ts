'use server'

import { getGamePredictionsForGameIds, getStoredGame } from '@/data/teams'
import { saveWithRetry } from '@/data/userPicks'
import { Database } from '@/lib/db'
import { buildPickRecord, PickRecord } from '@/lib/pickRecord'
import { pickRejection, PickRequest } from '@/lib/pickValidation'
import { verifyUser } from '@/lib/serverAuth'
import { generateMockGames } from '@/lib/mock/picks'
import { TeamModel } from '@/models/team'
import { UserPicksModel } from '@/models/userPicks'
import { getCurrentNHLSeason } from '@/utils/currentSeason'
import { DateTime } from 'luxon'

export interface PickFilters {
  season?: number
  pending?: boolean
  limit?: number
}

// Server actions are public endpoints: the user always comes from a
// verified ID token, and game details from the database

/**
 * Create or update the signed-in user's pick for a game
 */
export async function createPick(idToken: string, request: PickRequest) {
  const { uid } = await verifyUser(idToken)
  const game = await getStoredGame(request.gameId)
  const rejection = pickRejection(game, request, new Date())
  if (rejection || !game) throw new Error(rejection ?? 'Game not found')

  const db = Database.getInstance()
  await db.connect()

  const userPicks =
    (await UserPicksModel.findOne({ firebaseUid: uid })) ??
    new UserPicksModel({ firebaseUid: uid })

  await saveWithRetry(userPicks, (doc) =>
    doc.addPick({
      gameId: game.gameId,
      gameDate: game.gameDate,
      season: game.season,
      pickedTeam: request.pickedTeam,
      homeTeam: game.homeTeam,
      awayTeam: game.awayTeam,
      confidence: request.confidence,
    })
  )

  return { success: true }
}

/**
 * Delete the signed-in user's pick for a game that hasn't started
 */
export async function deletePick(idToken: string, gameId: number) {
  const { uid } = await verifyUser(idToken)

  const db = Database.getInstance()
  await db.connect()

  const userPicks = await UserPicksModel.findOne({ firebaseUid: uid })
  if (!userPicks) throw new Error('Pick not found')

  // Checks run inside the change so a retry re-checks the fresh copy
  await saveWithRetry(userPicks, (doc) => {
    const pick = doc.picks.find((p) => p.gameId === gameId)
    if (!pick) throw new Error('Pick not found')

    // The pick's stored start time, set from the database when it was made
    if (pick.gameDate <= new Date()) {
      throw new Error('Cannot delete picks for games that have already started')
    }

    doc.picks = doc.picks.filter((p) => p.gameId !== gameId)
    doc.refreshStats()
  })

  return { success: true }
}

/**
 * The signed-in user's picks, newest game first
 */
export async function getUserPicks(idToken: string, filters?: PickFilters) {
  const { uid } = await verifyUser(idToken)

  const db = Database.getInstance()
  await db.connect()

  const userPicks = await UserPicksModel.findOne({ firebaseUid: uid })
  if (!userPicks) return []

  let picks = [...userPicks.picks]
  if (filters?.season) {
    picks = picks.filter((p) => p.season === filters.season)
  }
  if (filters?.pending) {
    picks = picks.filter((p) => p.isCorrect === undefined)
  }
  picks.sort((a, b) => b.gameDate.getTime() - a.gameDate.getTime())
  if (filters?.limit) picks = picks.slice(0, filters.limit)

  return picks.map((p) => ({
    gameId: p.gameId,
    pickedTeam: p.pickedTeam,
  }))
}

/**
 * The signed-in user's record against the model this season
 */
export async function getPickRecord(idToken: string): Promise<PickRecord> {
  const { uid } = await verifyUser(idToken)

  const db = Database.getInstance()
  await db.connect()

  const season = Number(getCurrentNHLSeason())
  const userPicks = await UserPicksModel.findOne({ firebaseUid: uid }).lean()
  const picks = (userPicks?.picks ?? []).filter(
    (p) => p.season === season && p.isCorrect !== undefined
  )

  // The model's final pick for each game: its stored prediction
  const predictions = await getGamePredictionsForGameIds(
    picks.map((p) => p.gameId)
  )
  const modelPicks = new Map(
    predictions.map((p) => [p.gameId, p.predictedWinner])
  )

  return buildPickRecord(picks, modelPicks, season, DateTime.now())
}

/**
 * Get upcoming games available for picks — next 7 days from the team documents.
 * Games are sourced from stored season data (prediction set, no outcome yet),
 * so no NHL API calls are needed.
 */
export async function getTomorrowsGames() {
  if (process.env.USE_MOCK_GAMES === 'true') {
    return generateMockGames()
  }

  const db = Database.getInstance()
  await db.connect()

  const now = DateTime.now()
  const startOfToday = now.startOf('day')
  const weekFromNow = startOfToday.plus({ days: 7 })
  const season = Number(getCurrentNHLSeason())

  const records = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: false },
        'seasons.games.prediction': { $exists: true },
        'seasons.games.gameDate': {
          $gte: startOfToday.toJSDate(),
          $lte: weekFromNow.toJSDate(),
        },
      },
    },
    {
      $project: {
        homeAbbrev: '$triCode',
        homeLogo: '$logo',
        homeElo: '$seasons.games.eloBefore',
        season: '$seasons.season',
        gameId: '$seasons.games.gameId',
        gameDate: '$seasons.games.gameDate',
        opponent: '$seasons.games.opponent',
        winProbability: '$seasons.games.prediction.winProbability',
      },
    },
    { $sort: { gameDate: 1 } },
  ])

  const allTeams = await TeamModel.find(
    {},
    { triCode: 1, logo: 1, currentElo: 1 }
  ).lean()
  const teamMap = new Map(allTeams.map((t) => [t.triCode, t]))

  return records.map((r) => {
    const away = teamMap.get(r.opponent)
    const homeWinProb: number = r.winProbability ?? 0.5
    const nhleLogoUrl = (abbrev: string) =>
      `https://assets.nhle.com/logos/nhl/svg/${abbrev}_light.svg`

    return {
      gameId: r.gameId as number,
      season: r.season as number,
      gameDate: (r.gameDate as Date).toISOString(),
      homeTeam: {
        abbrev: r.homeAbbrev as string,
        logo: (r.homeLogo as string | undefined) ?? nhleLogoUrl(r.homeAbbrev),
        eloBefore: r.homeElo as number,
        score: 0,
      },
      awayTeam: {
        abbrev: r.opponent as string,
        logo: away?.logo ?? nhleLogoUrl(r.opponent),
        eloBefore: away?.currentElo ?? 1500,
        score: 0,
      },
      expectedResult: {
        homeTeam: homeWinProb,
        awayTeam: 1 - homeWinProb,
      },
    }
  })
}

/**
 * The signed-in user's overall stats
 */
export async function getUserStats(idToken: string) {
  const { uid } = await verifyUser(idToken)

  const db = Database.getInstance()
  await db.connect()

  const userPicks = await UserPicksModel.findOne({ firebaseUid: uid })
  if (!userPicks) {
    return {
      totalPicks: 0,
      correctPicks: 0,
      accuracy: 0,
      currentStreak: 0,
      longestStreak: 0,
      totalPoints: 0,
      rank: undefined,
      beatStatbarnCount: 0,
    }
  }

  return {
    totalPicks: userPicks.totalPicks,
    correctPicks: userPicks.correctPicks,
    accuracy: userPicks.accuracy,
    currentStreak: userPicks.currentStreak,
    longestStreak: userPicks.longestStreak,
    totalPoints: userPicks.totalPoints,
    rank: userPicks.rank,
    beatStatbarnCount: userPicks.beatStatbarnCount,
  }
}

/**
 * Get leaderboard of top predictors
 */
export async function getLeaderboard(limit: number = 10, season?: number) {
  try {
    const db = Database.getInstance()
    await db.connect()

    let query = {}

    // If season specified, filter by users who have picks in that season
    if (season) {
      query = {
        'seasonStats.season': season,
      }
    }

    const leaderboard = await UserPicksModel.find(query)
      .sort({ totalPoints: -1, accuracy: -1 })
      .limit(limit)
      .select(
        'firebaseUid totalPicks correctPicks accuracy currentStreak totalPoints'
      )
      .lean()

    return leaderboard.map((user, index) => ({
      rank: index + 1,
      firebaseUid: user.firebaseUid,
      totalPicks: user.totalPicks,
      correctPicks: user.correctPicks,
      accuracy: user.accuracy,
      currentStreak: user.currentStreak,
      totalPoints: user.totalPoints,
    }))
  } catch (error) {
    console.error('Error getting leaderboard:', error)
    throw error
  }
}
