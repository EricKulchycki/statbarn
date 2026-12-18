import mongoose from 'mongoose'
import { Database } from '../src/lib/db'
import { UserPicksModel } from '../src/models/userPicks'
import { picksService } from '../src/services/picks.service'

// Scores every pending pick whose game has finished, however old. The
// nightly cron only looks back 14 days; use this to clear a backlog.
// Dry run by default.

async function main() {
  const flags = process.argv.slice(2)
  if (flags.some((f) => f !== '--apply')) {
    throw new Error('Usage: npm run picks:process [-- --apply]')
  }

  await Database.getInstance().connect()
  const pending = await UserPicksModel.aggregate<{
    _id: string
    picks: number
  }>([
    { $unwind: '$picks' },
    {
      $match: {
        'picks.isCorrect': { $exists: false },
        'picks.gameDate': { $lte: new Date() },
      },
    },
    { $group: { _id: '$firebaseUid', picks: { $sum: 1 } } },
  ])
  console.log('Pending picks for started games, by user:')
  for (const row of pending) console.log(`  ${row._id}: ${row.picks}`)

  if (!flags.includes('--apply')) {
    console.log('\nDry run. Re-run with --apply to score them.')
    return
  }

  const stats = await picksService.processPendingPicks()
  console.log(
    `\nScored ${stats.picksProcessed} picks for ${stats.usersProcessed} user updates across ${stats.gamesProcessed} games on ${stats.dates.length} dates (${stats.beatStatbarnCount} beat Statbarn).`
  )
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
