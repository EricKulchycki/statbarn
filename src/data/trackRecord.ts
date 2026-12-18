import { Database } from '@/lib/db'
import type { TrackRecordGame } from '@/lib/trackRecord'
import { TeamModel } from '@/models/team'

const connectDatabase = () => Database.getInstance().connect()

// Each settled game once (home side) with the prediction stored before it
export async function getSeasonTrackRecordGames(
  season: number
): Promise<TrackRecordGame[]> {
  await connectDatabase()
  return TeamModel.aggregate<TrackRecordGame>([
    { $match: { 'seasons.season': season } },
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
        gameId: '$seasons.games.gameId',
        // Games stored before scheduleDate existed fall back to their UTC day
        scheduleDate: {
          $ifNull: [
            '$seasons.games.scheduleDate',
            {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$seasons.games.gameDate',
              },
            },
          ],
        },
        homeTeam: '$triCode',
        awayTeam: '$seasons.games.opponent',
        homeWinProbability: '$seasons.games.prediction.winProbability',
        baseHomeWinProbability: '$seasons.games.prediction.baseWinProbability',
        predictedHomeWin: '$seasons.games.prediction.predictedWin',
        homeWon: '$seasons.games.outcome.actualWin',
        homeScore: '$seasons.games.outcome.score.team',
        awayScore: '$seasons.games.outcome.score.opponent',
        // Predictions stored before versioning are the original model
        modelVersion: {
          $ifNull: ['$seasons.games.prediction.modelVersion', 'v1'],
        },
      },
    },
  ])
}

// Settled games with no stored prediction; the header accuracy counts these
// as misses, the track record leaves them out
export async function countSeasonUnpredictedGames(
  season: number
): Promise<number> {
  await connectDatabase()
  const [result] = await TeamModel.aggregate<{ total: number }>([
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons' },
    { $match: { 'seasons.season': season } },
    { $unwind: '$seasons.games' },
    {
      $match: {
        'seasons.games.isHome': true,
        'seasons.games.outcome': { $exists: true },
        'seasons.games.prediction.winProbability': { $exists: false },
      },
    },
    { $count: 'total' },
  ])
  return result?.total ?? 0
}
