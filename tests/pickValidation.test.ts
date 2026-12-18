import { describe, expect, it } from 'vitest'
import type { StoredGame } from '../src/data/teams'
import { pickRejection } from '../src/lib/pickValidation'

const NOW = new Date('2026-11-03T18:00:00Z')

const game: StoredGame = {
  gameId: 1,
  season: 20262027,
  gameDate: new Date('2026-11-04T00:00:00Z'),
  homeTeam: 'TOR',
  awayTeam: 'BOS',
}

describe('pickRejection', () => {
  it('allows either team before the game starts', () => {
    expect(pickRejection(game, { pickedTeam: 'TOR' }, NOW)).toBeNull()
    expect(
      pickRejection(game, { pickedTeam: 'BOS', confidence: 5 }, NOW)
    ).toBeNull()
  })

  it('rejects an unknown game', () => {
    expect(pickRejection(null, { pickedTeam: 'TOR' }, NOW)).toBe(
      'Game not found'
    )
  })

  it('rejects a game that has started, using the stored start time', () => {
    const started = { ...game, gameDate: new Date('2026-11-03T17:59:00Z') }
    expect(pickRejection(started, { pickedTeam: 'TOR' }, NOW)).toBe(
      'This game has already started'
    )
  })

  it('rejects a team not in the game', () => {
    expect(pickRejection(game, { pickedTeam: 'EDM' }, NOW)).toBe(
      'Pick one of the two teams in this game'
    )
  })

  it('rejects confidence outside 1–5 or not whole', () => {
    for (const confidence of [0, 6, 2.5, NaN]) {
      expect(pickRejection(game, { pickedTeam: 'TOR', confidence }, NOW)).toBe(
        'Confidence must be a whole number from 1 to 5'
      )
    }
  })
})
