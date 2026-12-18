import { Team } from '@/types/team'

export function getTeamLogo(teams: Team[], abbrev: string): string | undefined {
  const team = teams.find((t) => t.triCode === abbrev)
  return team?.logo
}

export function teamPagePath(abbrev: string): string {
  return `/historical/${abbrev}`
}

export function getTeamFullName(
  teams: Team[],
  abbrev: string
): string | undefined {
  const team = teams.find((t) => t.triCode === abbrev)
  return team?.fullName
}
