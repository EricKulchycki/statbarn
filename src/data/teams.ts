import { Database } from '@/lib/db'
import type { ReplayGame } from '@/lib/modelBacktest'
import { TeamModel } from '@/models/team'
import { GamePrediction } from '@/types/gamePrediction'
import { ModelSnapshot } from '@/types/modelVersion'
import { Team, TeamSeasonGame } from '@/types/team'
import { ForecastOutcome } from '@/utils/brierScore'
import { toDomainTeam } from '@/utils/converters/team'
import { getCurrentNHLSeason } from '@/utils/currentSeason'
import { PipelineStage } from 'mongoose'

// Every query awaits this so callers never depend on a layout having connected
const connectDatabase = () => Database.getInstance().connect()

export interface LatestELO {
  abbrev: string
  elo: number
  season: number
}

export interface TeamAccuracyStat {
  triCode: string
  correct: number
  total: number
  accuracy: number
}

export async function getTeamAccuracyBySeason(
  season: number
): Promise<TeamAccuracyStat[]> {
  await connectDatabase()
  const results = await TeamModel.aggregate([
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.outcome': { $exists: true },
        'seasons.games.prediction': { $exists: true },
      },
    },
    {
      $group: {
        _id: '$triCode',
        correct: {
          $sum: {
            $cond: [
              {
                $eq: [
                  '$seasons.games.prediction.predictedWin',
                  '$seasons.games.outcome.actualWin',
                ],
              },
              1,
              0,
            ],
          },
        },
        total: { $sum: 1 },
      },
    },
    {
      $project: {
        triCode: '$_id',
        correct: 1,
        total: 1,
        accuracy: { $divide: ['$correct', '$total'] },
      },
    },
    { $sort: { accuracy: -1 } },
  ])
  return results.map((r) => ({
    triCode: r.triCode,
    correct: r.correct,
    total: r.total,
    accuracy: r.accuracy,
  }))
}

export async function getTeams(): Promise<Team[]> {
  await connectDatabase()
  const teamModel = await TeamModel.find().exec()
  return teamModel.map(toDomainTeam)
}

export async function getTeamById(id: number): Promise<Team | null> {
  await connectDatabase()
  const team = await TeamModel.findOne({ id }).exec()
  return team ? toDomainTeam(team) : null
}

export async function getTeamByAbbrev(abbrev: string): Promise<Team | null> {
  await connectDatabase()
  const team = await TeamModel.findOne({ triCode: abbrev }).exec()
  return team ? toDomainTeam(team) : null
}

export async function getLatestEloData(): Promise<LatestELO[]> {
  await connectDatabase()
  const currentSeason = Number(getCurrentNHLSeason())
  const teams = await TeamModel.find(
    { currentElo: { $exists: true } },
    { triCode: 1, currentElo: 1 }
  ).lean()
  return teams.map((team) => ({
    abbrev: team.triCode,
    elo: team.currentElo!,
    season: currentSeason,
  }))
}

export async function getTeamSeasonGames(
  abbrev: string,
  season: number,
  limit?: number
): Promise<TeamSeasonGame[]> {
  await connectDatabase()
  const pipeline: PipelineStage[] = [
    { $match: { triCode: abbrev } },
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    { $sort: { 'seasons.games.gameDate': -1 } },
    { $replaceRoot: { newRoot: '$seasons.games' } },
  ]
  if (limit) pipeline.push({ $limit: limit })
  return TeamModel.aggregate(pipeline)
}

export async function getLeagueGameHistoryByTeam(
  season: number,
  limit: number
): Promise<{ [abbrev: string]: TeamSeasonGame[] }> {
  await connectDatabase()
  const teams = await TeamModel.find(
    { 'seasons.season': season },
    { triCode: 1, 'seasons.$': 1 }
  ).lean()

  const result: { [abbrev: string]: TeamSeasonGame[] } = {}
  for (const team of teams) {
    const seasonDoc = team.seasons?.find(
      (s: { season: number }) => s.season === season
    )
    if (!seasonDoc) continue
    const games = (seasonDoc.games as TeamSeasonGame[])
      .filter((g) => g.outcome)
      .sort(
        (a, b) =>
          new Date(a.gameDate).getTime() - new Date(b.gameDate).getTime()
      )
      .slice(-limit)
    result[team.triCode] = games
  }
  return result
}

export async function getMatchupHistoryForTeam(
  teamA: string,
  teamB: string,
  limit: number,
  season?: number
): Promise<TeamSeasonGame[]> {
  await connectDatabase()
  const pipeline: PipelineStage[] = [
    { $match: { triCode: teamA } },
    { $unwind: '$seasons' },
    ...(season !== undefined ? [{ $match: { 'seasons.season': season } }] : []),
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.opponent': teamB,
        'seasons.games.outcome': { $exists: true },
      },
    },
    { $sort: { 'seasons.games.gameDate': -1 } },
    { $limit: limit },
    { $replaceRoot: { newRoot: '$seasons.games' } },
  ]
  return TeamModel.aggregate(pipeline)
}

export async function getGamePredictionsForGameIds(
  gameIds: number[]
): Promise<GamePrediction[]> {
  await connectDatabase()
  const results = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.gameId': { $in: gameIds },
        'seasons.games.isHome': true,
      },
    },
    { $project: { triCode: 1, game: '$seasons.games' } },
  ])
  return results.map((r) => teamGameToGamePrediction(r.triCode, r.game))
}

export async function getCompletedGamesForDate(
  scheduleDate: string
): Promise<GamePrediction[]> {
  await connectDatabase()
  const results = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
        'seasons.games.scheduleDate': scheduleDate,
      },
    },
    { $project: { triCode: 1, game: '$seasons.games' } },
  ])
  return results.map((r) => teamGameToGamePrediction(r.triCode, r.game))
}

export async function getAllGamePredictionsForSeason(
  season: number
): Promise<GamePrediction[]> {
  await connectDatabase()
  const results = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
      },
    },
    { $project: { triCode: 1, game: '$seasons.games' } },
  ])
  return results.map((r) => teamGameToGamePrediction(r.triCode, r.game))
}

export async function countSeasonGames(season: number): Promise<number> {
  await connectDatabase()
  const result = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
      },
    },
    { $count: 'total' },
  ])
  return result[0]?.total ?? 0
}

export async function countSeasonCorrectPredictions(
  season: number
): Promise<number> {
  await connectDatabase()
  const result = await TeamModel.aggregate([
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
        $expr: {
          $eq: [
            '$seasons.games.prediction.predictedWin',
            '$seasons.games.outcome.actualWin',
          ],
        },
      },
    },
    { $count: 'total' },
  ])
  return result[0]?.total ?? 0
}

// Every completed game once (home side), across all seasons, for replays
export async function getCompletedGamesAllSeasons(): Promise<ReplayGame[]> {
  await connectDatabase()
  return TeamModel.aggregate<ReplayGame>([
    { $unwind: '$seasons' },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
      },
    },
    {
      $project: {
        _id: 0,
        season: '$seasons.season',
        gameDate: '$seasons.games.gameDate',
        home: '$triCode',
        away: '$seasons.games.opponent',
        homeScore: '$seasons.games.outcome.score.team',
        awayScore: '$seasons.games.outcome.score.opponent',
      },
    },
  ])
}

export interface TeamSeasonGames {
  triCode: string
  games: TeamSeasonGame[]
}

export async function getSeasonGamesByTeam(
  season: number
): Promise<TeamSeasonGames[]> {
  await connectDatabase()
  return TeamModel.aggregate<TeamSeasonGames>([
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $project: { _id: 0, triCode: 1, games: '$seasons.games' } },
  ])
}

export async function getSeasonForecastOutcomes(
  season: number
): Promise<ForecastOutcome[]> {
  await connectDatabase()
  return TeamModel.aggregate<ForecastOutcome>([
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
        'seasons.games.prediction.winProbability': { $exists: true },
      },
    },
    {
      $project: {
        _id: 0,
        probability: '$seasons.games.prediction.winProbability',
        occurred: '$seasons.games.outcome.actualWin',
      },
    },
  ])
}

function teamGameToGamePrediction(
  homeAbbrev: string,
  game: TeamSeasonGame
): GamePrediction {
  const homeWinProb = game.prediction?.winProbability ?? 0.5
  return {
    gameId: game.gameId,
    homeTeam: homeAbbrev,
    awayTeam: game.opponent,
    homeTeamWinProbability: homeWinProb,
    awayTeamWinProbability: 1 - homeWinProb,
    predictedWinner: homeWinProb >= 0.5 ? homeAbbrev : game.opponent,
    gameDate: new Date(game.gameDate),
    // Predictions stored before versioning are the original model
    modelVersion: game.prediction?.modelVersion ?? 'v1',
    outcome: game.outcome
      ? {
          homeScore: game.outcome.score.team,
          awayScore: game.outcome.score.opponent,
          winner: game.outcome.actualWin ? homeAbbrev : game.opponent,
          correctPrediction:
            game.prediction != null
              ? game.prediction.predictedWin === game.outcome.actualWin
              : false,
        }
      : undefined,
  }
}

export async function saveTeamGameOutcome(
  abbrev: string,
  season: number,
  gameInfo: {
    gameId: number
    gameDate: Date
    scheduleDate: string
    opponent: string
    isHome: boolean
  },
  eloBefore: number,
  outcome: NonNullable<TeamSeasonGame['outcome']>
): Promise<void> {
  await connectDatabase()
  await TeamModel.updateOne(
    { triCode: abbrev, 'seasons.season': { $ne: season } },
    { $push: { seasons: { season, startElo: eloBefore, games: [] } } }
  )

  const updateResult = await TeamModel.updateOne(
    { triCode: abbrev },
    {
      $set: {
        currentElo: outcome.eloAfter,
        'seasons.$[s].games.$[g].outcome': outcome,
        'seasons.$[s].games.$[g].eloBefore': eloBefore,
        'seasons.$[s].games.$[g].scheduleDate': gameInfo.scheduleDate,
      },
    },
    {
      arrayFilters: [{ 's.season': season }, { 'g.gameId': gameInfo.gameId }],
    }
  )

  if (updateResult.modifiedCount === 0) {
    await TeamModel.updateOne(
      { triCode: abbrev, 'seasons.season': season },
      {
        $set: { currentElo: outcome.eloAfter },
        $push: {
          'seasons.$.games': { ...gameInfo, eloBefore, outcome },
        },
      }
    )
  }
}

export interface StoredGame {
  gameId: number
  season: number
  gameDate: Date
  homeTeam: string
  awayTeam: string
}

// A scheduled game as stored on its home team, so callers never have to
// trust teams or start times sent from the browser
export async function getStoredGame(
  gameId: number
): Promise<StoredGame | null> {
  await connectDatabase()
  const [game] = await TeamModel.aggregate<StoredGame>([
    { $match: { 'seasons.games.gameId': gameId } },
    { $unwind: '$seasons' },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.gameId': gameId,
        'seasons.games.isHome': true,
      },
    },
    {
      $project: {
        _id: 0,
        gameId: '$seasons.games.gameId',
        season: '$seasons.season',
        gameDate: '$seasons.games.gameDate',
        homeTeam: '$triCode',
        awayTeam: '$seasons.games.opponent',
      },
    },
    { $limit: 1 },
  ])
  return game ?? null
}

// Sets a team's rating outside the nightly run, logging the change in
// eloResets. Stored games, outcomes and predictions are left as they are.
export async function resetTeamElo(
  triCode: string,
  toElo: number,
  reason: string,
  date: Date
): Promise<void> {
  await connectDatabase()
  const team = await TeamModel.findOne({ triCode }, { currentElo: 1 }).lean()
  if (!team) throw new Error(`No team "${triCode}"`)

  await TeamModel.updateOne(
    { triCode },
    {
      $set: { currentElo: toElo },
      $push: {
        eloResets: { date, reason, fromElo: team.currentElo ?? toElo, toElo },
      },
    }
  )
}

export async function recalculatePredictionsForTeam(
  abbrev: string,
  season: number,
  currentElos: { [abbrev: string]: number },
  model: ModelSnapshot
): Promise<void> {
  await connectDatabase()
  const { predictorService } = await import('@/services/predictor.service')
  const { version: modelVersion, params } = model

  const team = await TeamModel.findOne({ triCode: abbrev })
  if (!team) return

  const seasonDoc = team.seasons.find(
    (s: { season: number }) => s.season === season
  )
  if (!seasonDoc) return

  const teamElo = currentElos[abbrev] ?? params.initialRating

  for (const game of seasonDoc.games) {
    if (game.outcome) continue

    const opponentElo = currentElos[game.opponent] ?? params.initialRating
    const result = predictorService.predictGame(
      {
        homeAbbrev: game.isHome ? abbrev : game.opponent,
        awayAbbrev: game.isHome ? game.opponent : abbrev,
        homeElo: game.isHome ? teamElo : opponentElo,
        awayElo: game.isHome ? opponentElo : teamElo,
      },
      params
    )

    const winProbability = game.isHome
      ? result.homeWinProbability
      : result.awayWinProbability

    game.prediction = {
      winProbability,
      predictedWin: winProbability >= 0.5,
      modelVersion,
    }
  }

  team.markModified('seasons')
  await team.save()
}

export async function saveTeamSeasonPredictions(
  abbrev: string,
  season: number,
  games: Array<{
    gameId: number
    gameDate: Date
    scheduleDate: string
    opponent: string
    isHome: boolean
    eloBefore: number
    prediction: NonNullable<TeamSeasonGame['prediction']>
  }>
): Promise<void> {
  if (games.length === 0) return
  await connectDatabase()

  const team = await TeamModel.findOne({ triCode: abbrev })
  if (!team) return

  let seasonDoc = team.seasons.find(
    (s: { season: number }) => s.season === season
  )

  if (!seasonDoc) {
    team.seasons.push({ season, startElo: games[0].eloBefore, games: [] })
    seasonDoc = team.seasons[team.seasons.length - 1]
  }

  for (const g of games) {
    const existing = seasonDoc.games.find(
      (sg: { gameId: number }) => sg.gameId === g.gameId
    )
    if (existing) {
      existing.prediction = g.prediction
      existing.eloBefore = g.eloBefore
      existing.scheduleDate = g.scheduleDate
    } else {
      seasonDoc.games.push(g)
    }
  }

  team.markModified('seasons')
  await team.save()
}
