import { unstable_cache } from 'next/cache'

/**
 * Cache accuracy stats for 5 minutes
 * This data changes slowly (only when new games finish)
 */
export const getCachedAccuracyStats = unstable_cache(
  async (season: number) => {
    const { eloService } = await import('@/services/elo.service')

    const [totalGames, correctPredictions, brierScore] = await Promise.all([
      eloService.countSeasonsGames(season),
      eloService.countSeasonsCorrectPredictions(season),
      eloService.getSeasonBrierScore(season),
    ])

    return {
      totalGames,
      correctPredictions,
      percentage: totalGames > 0 ? (correctPredictions / totalGames) * 100 : 0,
      brierScore,
    }
  },
  ['accuracy-stats'],
  {
    revalidate: 300, // 5 minutes
    tags: ['accuracy-stats'],
  }
)

/**
 * Cache back-to-back stats for 1 hour
 * Recomputed from stored outcomes, so it follows the nightly outcome cron
 */
export const getCachedBackToBackStats = unstable_cache(
  async (season: number) => {
    const { eloService } = await import('@/services/elo.service')
    return eloService.getSeasonBackToBackStats(season)
  },
  ['b2b-stats'],
  {
    revalidate: 3600,
    tags: ['b2b-stats'],
  }
)

/**
 * Cache track record inputs for 5 minutes, matching the accuracy chip
 * Stored predictions only change when the nightly outcome run settles games
 */
export const getCachedTrackRecordGames = unstable_cache(
  async (season: number) => {
    const { getSeasonTrackRecordGames, countSeasonUnpredictedGames } =
      await import('@/data/trackRecord')

    const [games, unpredicted] = await Promise.all([
      getSeasonTrackRecordGames(season),
      countSeasonUnpredictedGames(season),
    ])
    return { games, unpredicted }
  },
  ['track-record-games'],
  {
    revalidate: 300,
    tags: ['track-record-games'],
  }
)
