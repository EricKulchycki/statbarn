import { NextResponse } from 'next/server'
import { isAuthorizedCron, unauthorizedCronResponse } from '@/lib/cronAuth'
import { Database } from '@/lib/db'
import { picksService } from '@/services/picks.service'

// Catches up on missed nights, but stops retrying games (e.g. postponed)
// after this long
const LOOKBACK_DAYS = 14

/**
 * Scores pending picks for completed games and refreshes user stats.
 * Runs daily via cron.
 *
 * GET /api/picks/processResults
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorizedCronResponse()

  try {
    const db = Database.getInstance()
    await db.connect()

    const stats = await picksService.processPendingPicks(
      undefined,
      LOOKBACK_DAYS
    )

    return NextResponse.json({ success: true, ...stats })
  } catch (error) {
    console.error('Error processing pick results:', error)
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
