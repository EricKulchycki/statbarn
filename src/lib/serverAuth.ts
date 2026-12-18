import { getApps, initializeApp } from 'firebase-admin/app'
import { DecodedIdToken, getAuth } from 'firebase-admin/auth'

// Server-only. Server actions are public endpoints, so they identify the
// user from a Firebase ID token (from user.getIdToken() in the browser),
// never from a uid the browser sends.

const APP_NAME = 'statbarn-server-auth'

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

// Verifying ID tokens needs only the project ID (Google's public keys check
// the signature), so no service-account credentials are required
function adminAuth() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId) {
    throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set')
  }
  const app =
    getApps().find((a) => a.name === APP_NAME) ??
    initializeApp({ projectId }, APP_NAME)
  return getAuth(app)
}

export async function verifyUser(
  idToken: string | undefined
): Promise<DecodedIdToken> {
  if (!idToken) throw new AuthError('Sign in to continue')
  try {
    return await adminAuth().verifyIdToken(idToken)
  } catch {
    throw new AuthError('Your session has expired. Sign in again.')
  }
}
