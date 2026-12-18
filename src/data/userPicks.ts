import { UserPicksDocument, UserPicksModel } from '@/models/userPicks'
import mongoose from 'mongoose'

const MAX_ATTEMPTS = 3

/**
 * Applies a change to a user's picks and saves it. If another write landed
 * since the document was read (a pick made while results are being settled),
 * Mongoose rejects the save with a VersionError; the change is then re-run on
 * a fresh copy, so any checks it makes see the current picks. Skips the save
 * when the change modified nothing.
 */
export async function saveWithRetry<T>(
  doc: UserPicksDocument,
  change: (doc: UserPicksDocument) => T
): Promise<T> {
  let current = doc
  for (let attempt = 1; ; attempt++) {
    const result = change(current)
    if (!current.isModified()) return result

    try {
      await current.save()
      return result
    } catch (error) {
      const conflict = error instanceof mongoose.Error.VersionError
      if (!conflict || attempt >= MAX_ATTEMPTS) throw error

      const fresh = await UserPicksModel.findById(current._id)
      if (!fresh) throw error
      current = fresh
    }
  }
}
