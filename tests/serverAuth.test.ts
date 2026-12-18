import { beforeEach, describe, expect, it, vi } from 'vitest'

const verifyIdToken = vi.fn()
vi.mock('firebase-admin/app', () => ({
  getApps: () => [],
  initializeApp: vi.fn(() => ({})),
}))
vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({ verifyIdToken }),
}))

import { AuthError, verifyUser } from '../src/lib/serverAuth'

describe('verifyUser', () => {
  beforeEach(() => {
    verifyIdToken.mockReset()
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'statbarn-test')
  })

  it('returns the verified token, whose uid callers use', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'user-1' })
    await expect(verifyUser('good-token')).resolves.toEqual({ uid: 'user-1' })
    expect(verifyIdToken).toHaveBeenCalledWith('good-token')
  })

  it('rejects a missing token without calling Firebase', async () => {
    await expect(verifyUser(undefined)).rejects.toBeInstanceOf(AuthError)
    expect(verifyIdToken).not.toHaveBeenCalled()
  })

  it('rejects a token Firebase refuses (forged, expired, other project)', async () => {
    verifyIdToken.mockRejectedValue(new Error('auth/id-token-expired'))
    await expect(verifyUser('bad-token')).rejects.toThrow(
      'Your session has expired. Sign in again.'
    )
  })
})
