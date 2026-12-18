export interface Standing {
  teamLogo: string
  teamAbbrev: {
    default: string
  }
  // 1–32 league-wide position, with the NHL's tie-breakers applied
  leagueSequence: number
  points: number
}
