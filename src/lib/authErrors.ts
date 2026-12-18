// Turns Firebase Auth errors into messages a user can act on.

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-email': 'Enter your email address first.',
  'auth/email-already-in-use':
    'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/too-many-requests':
    'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Network error. Check your connection.',
  // Project setup problems: the provider is disabled in the Firebase
  // console, or this site's domain is not an authorized domain
  'auth/operation-not-allowed':
    'This sign-in method is not available right now. Try another one.',
  'auth/unauthorized-domain':
    'Sign-in is not set up for this site yet. Try again later.',
}

const FALLBACK = 'Something went wrong. Try again.'

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined
  }
  const { code } = error
  return typeof code === 'string' ? code : undefined
}

export function authErrorMessage(error: unknown): string {
  const code = errorCode(error)
  if (code !== undefined && code in MESSAGES) return MESSAGES[code]
  return FALLBACK
}
