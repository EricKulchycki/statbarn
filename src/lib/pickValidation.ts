import type { StoredGame } from '@/data/teams'

export interface PickRequest {
  gameId: number
  pickedTeam: string
  // 1–5, optional
  confidence?: number
}

// Why a pick can't be made or changed, or null if it can
export function pickRejection(
  game: StoredGame | null,
  request: Pick<PickRequest, 'pickedTeam' | 'confidence'>,
  now: Date
): string | null {
  if (!game) return 'Game not found'
  if (game.gameDate <= now) return 'This game has already started'
  if (
    request.pickedTeam !== game.homeTeam &&
    request.pickedTeam !== game.awayTeam
  ) {
    return 'Pick one of the two teams in this game'
  }
  const { confidence } = request
  if (
    confidence !== undefined &&
    !(Number.isInteger(confidence) && confidence >= 1 && confidence <= 5)
  ) {
    return 'Confidence must be a whole number from 1 to 5'
  }
  return null
}
