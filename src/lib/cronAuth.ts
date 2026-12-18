import { timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'

// Server-only. Cron routes are public URLs, so they only run when the caller
// sends `Authorization: Bearer <CRON_SECRET>`. Vercel adds this header to
// cron invocations when the CRON_SECRET env var is set.

export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  // Fail closed: an unset secret must not leave the routes open
  if (!secret) return false

  const header = request.headers.get('authorization') ?? ''
  const expected = Buffer.from(`Bearer ${secret}`)
  const actual = Buffer.from(header)

  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export function unauthorizedCronResponse() {
  return NextResponse.json(
    { success: false, error: 'Unauthorized' },
    { status: 401 }
  )
}
