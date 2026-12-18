// Pure pick scoring, shared by the nightly results job, the backfill script
// and the UserPicks model. Points rules are unchanged from the original
// service; see calculatePoints.

export interface ScorablePick {
  gameId: number
  gameDate: Date
  season: number
  pickedTeam: string
  confidence?: number
  isCorrect?: boolean
  actualWinner?: string
  points?: number
  beatStatbarn?: boolean
}

export interface GameResult {
  winner: string
  // null when Statbarn had no prediction for the game
  statbarnPick: string | null
}

export interface SeasonPickStats {
  season: number
  picks: number
  correct: number
  accuracy: number
  points: number
}

export interface PickSummary {
  totalPicks: number
  correctPicks: number
  // Percent of settled picks; pending picks don't count against it
  accuracy: number
  currentStreak: number
  longestStreak: number
  totalPoints: number
  beatStatbarnCount: number
  seasonStats: SeasonPickStats[]
}

export function isSettled(pick: ScorablePick): boolean {
  return pick.isCorrect === true || pick.isCorrect === false
}

function byGameDate(a: ScorablePick, b: ScorablePick): number {
  return a.gameDate.getTime() - b.gameDate.getTime() || a.gameId - b.gameId
}

export function calculatePoints(
  pick: Pick<ScorablePick, 'pickedTeam' | 'confidence'>,
  result: GameResult,
  // Correct picks in a row before this one
  streakBefore: number
): number {
  if (pick.pickedTeam !== result.winner) return 0

  let points = 1

  // Upset: Statbarn's pick lost
  if (result.statbarnPick && result.winner !== result.statbarnPick) points += 1

  if (pick.confidence === 5) points += 1

  if (streakBefore >= 20) points += 3
  else if (streakBefore >= 10) points += 2
  else if (streakBefore >= 5) points += 1

  // Beat Statbarn: right where Statbarn picked the other team
  if (result.statbarnPick && pick.pickedTeam !== result.statbarnPick) {
    points += 2
  }

  return points
}

/**
 * Settles every pending pick that has a result, in game order so each pick's
 * streak bonus reflects the picks before it. Already-settled picks keep their
 * stored points. Returns the picks that were settled.
 */
export function settlePicks<T extends ScorablePick>(
  picks: T[],
  results: Map<number, GameResult>
): T[] {
  const settled: T[] = []
  let streak = 0

  for (const pick of [...picks].sort(byGameDate)) {
    const result = results.get(pick.gameId)
    if (!isSettled(pick) && result) {
      pick.points = calculatePoints(pick, result, streak)
      pick.isCorrect = pick.pickedTeam === result.winner
      pick.actualWinner = result.winner
      pick.beatStatbarn =
        pick.isCorrect &&
        result.statbarnPick !== null &&
        pick.pickedTeam !== result.statbarnPick
      settled.push(pick)
    }
    if (isSettled(pick)) streak = pick.isCorrect ? streak + 1 : 0
  }

  return settled
}

const percent = (correct: number, settled: number) =>
  settled === 0 ? 0 : (correct / settled) * 100

/** Every stored total, derived from the picks so they can't drift apart */
export function summarizePicks(picks: ScorablePick[]): PickSummary {
  const settled = [...picks].filter(isSettled).sort(byGameDate)

  let currentStreak = 0
  let longestStreak = 0
  for (const pick of settled) {
    currentStreak = pick.isCorrect ? currentStreak + 1 : 0
    longestStreak = Math.max(longestStreak, currentStreak)
  }

  const correctPicks = settled.filter((p) => p.isCorrect).length
  const sumPoints = (list: ScorablePick[]) =>
    list.reduce((sum, p) => sum + (p.points ?? 0), 0)

  const seasons = [...new Set(picks.map((p) => p.season))].sort()
  const seasonStats = seasons.map((season) => {
    const inSeason = settled.filter((p) => p.season === season)
    const correct = inSeason.filter((p) => p.isCorrect).length
    return {
      season,
      picks: picks.filter((p) => p.season === season).length,
      correct,
      accuracy: percent(correct, inSeason.length),
      points: sumPoints(inSeason),
    }
  })

  return {
    totalPicks: picks.length,
    correctPicks,
    accuracy: percent(correctPicks, settled.length),
    currentStreak,
    longestStreak,
    totalPoints: sumPoints(settled),
    beatStatbarnCount: settled.filter((p) => p.beatStatbarn).length,
    seasonStats,
  }
}
