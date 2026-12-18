import { describe, expect, it } from 'vitest'
import { authErrorMessage } from '../src/lib/authErrors'

describe('authErrorMessage', () => {
  it('maps bad credentials to one message that does not reveal which part was wrong', () => {
    const msg = 'Email or password is incorrect.'
    expect(authErrorMessage({ code: 'auth/invalid-credential' })).toBe(msg)
    expect(authErrorMessage({ code: 'auth/wrong-password' })).toBe(msg)
    expect(authErrorMessage({ code: 'auth/user-not-found' })).toBe(msg)
  })

  it('points an existing account toward sign in', () => {
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(
      /Sign in instead/
    )
  })

  it('explains a sign-in method disabled in the Firebase project', () => {
    expect(authErrorMessage({ code: 'auth/operation-not-allowed' })).toMatch(
      /not available/
    )
  })

  it('never shows raw Firebase text for unknown errors', () => {
    const raw = new Error('Firebase: Error (auth/internal-error).')
    expect(authErrorMessage(raw)).toBe('Something went wrong. Try again.')
    expect(authErrorMessage({ code: 'auth/some-new-code' })).toBe(
      'Something went wrong. Try again.'
    )
    expect(authErrorMessage(null)).toBe('Something went wrong. Try again.')
  })
})
