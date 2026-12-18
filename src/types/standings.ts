export interface Standing {
  teamLogo: string
  teamAbbrev: {
    default: string
  }
  // 1–32 league-wide position, with the NHL's tie-breakers applied
  leagueSequence: number
  points: number
  wins: number
  losses: number
  otLosses: number
  divisionSequence: number
  // 'W' | 'L' | 'OT'; absent before a team's first game
  streakCode?: string
  streakCount?: number
}
