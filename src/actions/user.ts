'use server'

import { UserModel } from '@/models/user'
import { Database } from '@/lib/db'
import { verifyUser } from '@/lib/serverAuth'

// Server actions are public endpoints: the user always comes from a
// verified ID token, never from a uid the browser sends

/**
 * Creates or updates the signed-in user's record from their verified token
 */
export async function syncUserToDatabase(idToken: string) {
  try {
    const token = await verifyUser(idToken)
    if (!token.email) throw new Error('Account has no email address')

    const db = Database.getInstance()
    await db.connect()

    const user = await UserModel.findOneAndUpdate(
      { firebaseUid: token.uid },
      {
        firebaseUid: token.uid,
        email: token.email,
        displayName: token.name || undefined,
        photoURL: token.picture || undefined,
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    )

    return {
      success: true,
      user: {
        firebaseUid: user.firebaseUid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        favoriteTeams: user.favoriteTeams,
      },
    }
  } catch (error) {
    console.error('Error syncing user to database:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

export async function updateUserFavoriteTeams(
  idToken: string,
  teams: string[]
) {
  try {
    const { uid } = await verifyUser(idToken)
    if (!Array.isArray(teams) || !teams.every((t) => /^[A-Z]{3}$/.test(t))) {
      throw new Error('Teams must be three-letter codes')
    }

    const db = Database.getInstance()
    await db.connect()

    const user = await UserModel.findOneAndUpdate(
      { firebaseUid: uid },
      { favoriteTeams: teams },
      { new: true }
    )

    if (!user) {
      return {
        success: false,
        error: 'User not found',
      }
    }

    return {
      success: true,
      favoriteTeams: user.favoriteTeams,
    }
  } catch (error) {
    console.error('Error updating favorite teams:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

/**
 * The signed-in user's own record
 */
export async function getCurrentUser(idToken: string) {
  try {
    const { uid } = await verifyUser(idToken)

    const db = Database.getInstance()
    await db.connect()

    const user = await UserModel.findOne({ firebaseUid: uid })
    if (!user) {
      return {
        success: false,
        error: 'User not found',
      }
    }

    return {
      success: true,
      user: {
        firebaseUid: user.firebaseUid,
        email: user.email,
        displayName: user.displayName,
        photoURL: user.photoURL,
        favoriteTeams: user.favoriteTeams,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    }
  } catch (error) {
    console.error('Error getting user:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}
