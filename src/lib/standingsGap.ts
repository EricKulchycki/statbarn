/**
 * How many spots higher our Elo ranking places a team than the league
 * standings do. Positive: the model rates them above their record.
 * Negative: their record is better than the model thinks they are.
 * Zero: both agree.
 */
export function standingsGap(eloRank: number, standingsRank: number): number {
  return standingsRank - eloRank
}

export function ordinal(n: number): string {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`
  switch (n % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}
