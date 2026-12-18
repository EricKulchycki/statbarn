import { getGamePredictionsForGameIds } from '@/data/teams'
import { saveWithRetry } from '@/data/userPicks'
import { GameResult } from '@/lib/pickScoring'
import { UserPicksModel } from '@/models/userPicks'
import { scheduleService } from '@/services/schedule.service'
import { NHLGame } from '@/types/game'
import { DateTime } from 'luxon'

export interface ProcessResultsStats {
  dates: string[]
  gamesProcessed: number
  picksProcessed: number
  usersProcessed: number
  beatStatbarnCount: number
}

// NHL schedule dates are Eastern
const SCHEDULE_ZONE = 'America/New_York'

export class PicksService {
  private static instance: PicksService

  private constructor() {}

  public static getInstance(): PicksService {
    if (!PicksService.instance) {
      PicksService.instance = new PicksService()
    }
    return PicksService.instance
  }

  /**
   * Scores every pick still pending for a game that has started, one schedule
   * date at a time from the oldest, so a missed night is caught up on the
   * next run. lookbackDays limits how far back to look (none = all).
   */
  async processPendingPicks(
    now: DateTime = DateTime.now(),
    lookbackDays?: number
  ): Promise<ProcessResultsStats> {
    const dates = await this.pendingPickDates(now, lookbackDays)
    const total: ProcessResultsStats = {
      dates,
      gamesProcessed: 0,
      picksProcessed: 0,
      usersProcessed: 0,
      beatStatbarnCount: 0,
    }

    for (const date of dates) {
      const stats = await this.processPickResults(date)
      total.gamesProcessed += stats.gamesProcessed
      total.picksProcessed += stats.picksProcessed
      total.usersProcessed += stats.usersProcessed
      total.beatStatbarnCount += stats.beatStatbarnCount
    }
    return total
  }

  /**
   * Scores pending picks for one schedule date's completed games
   */
  async processPickResults(date: string): Promise<ProcessResultsStats> {
    const schedule = await scheduleService.getScheduleByDate(date)
    const day = schedule.gameWeek.find((d) => d.date === date)
    const games = this.filterCompletedGames(day?.games ?? [])
    const results = await this.gameResults(games)

    const stats: ProcessResultsStats = {
      dates: [date],
      gamesProcessed: games.length,
      picksProcessed: 0,
      usersProcessed: 0,
      beatStatbarnCount: 0,
    }
    if (results.size === 0) return stats

    // $elemMatch: one pick must be both for these games and unsettled.
    // Separate conditions could be met by different picks.
    const users = await UserPicksModel.find({
      picks: {
        $elemMatch: {
          gameId: { $in: [...results.keys()] },
          isCorrect: { $exists: false },
        },
      },
    })

    for (const user of users) {
      // Retries if the user makes a pick while this run is settling theirs
      const settled = await saveWithRetry(user, (doc) => doc.settle(results))
      if (settled.length === 0) continue
      stats.usersProcessed++
      stats.picksProcessed += settled.length
      stats.beatStatbarnCount += settled.filter((p) => p.beatStatbarn).length
    }
    return stats
  }

  /**
   * Schedule dates (Eastern) of games that have started but still have
   * pending picks, oldest first
   */
  private async pendingPickDates(
    now: DateTime,
    lookbackDays?: number
  ): Promise<string[]> {
    const from =
      lookbackDays === undefined
        ? new Date(0)
        : now.minus({ days: lookbackDays }).toJSDate()

    const rows = await UserPicksModel.aggregate<{ _id: Date }>([
      { $unwind: '$picks' },
      {
        $match: {
          'picks.isCorrect': { $exists: false },
          'picks.gameDate': { $gte: from, $lte: now.toJSDate() },
        },
      },
      { $group: { _id: '$picks.gameDate' } },
    ])

    const dates = rows.map(
      (r) => DateTime.fromJSDate(r._id).setZone(SCHEDULE_ZONE).toISODate()!
    )
    return [...new Set(dates)].sort()
  }

  private async gameResults(
    games: NHLGame[]
  ): Promise<Map<number, GameResult>> {
    if (games.length === 0) return new Map()

    const predictions = await getGamePredictionsForGameIds(
      games.map((g) => g.id)
    )
    const statbarnPicks = new Map(
      predictions.map((p) => [p.gameId, p.predictedWinner])
    )

    return new Map(
      games.map((game) => [
        game.id,
        {
          winner:
            game.homeTeam.score > game.awayTeam.score
              ? game.homeTeam.abbrev
              : game.awayTeam.abbrev,
          statbarnPick: statbarnPicks.get(game.id) ?? null,
        },
      ])
    )
  }

  /**
   * Completed regular season games
   */
  private filterCompletedGames(games: NHLGame[]): NHLGame[] {
    return games.filter(
      (game) =>
        game.gameType === 2 &&
        (game.gameState === 'OFF' || game.gameState === 'FINAL') &&
        game.homeTeam.score !== game.awayTeam.score
    )
  }
}

export const picksService = PicksService.getInstance()
