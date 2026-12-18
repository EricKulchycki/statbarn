import { Standing } from '@/types/standings'

// Standings only move when games finish, so a 30 minute cache is plenty
const STANDINGS_REVALIDATE_SECONDS = 1800

// Returns [] if the NHL API is unavailable, so callers can render without
// standings context instead of failing
export async function getStandings(): Promise<Standing[]> {
  try {
    const res = await fetch('https://api-web.nhle.com/v1/standings/now', {
      next: { revalidate: STANDINGS_REVALIDATE_SECONDS },
    })
    if (!res.ok) return []
    const standings = await res.json()
    return (standings.standings ?? []) as Standing[]
  } catch (error) {
    console.error('Failed to fetch standings:', error)
    return []
  }
}
