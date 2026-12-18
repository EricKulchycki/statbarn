// Holds the one action a signed-out user tried to take (e.g. making a pick)
// so it can run once they finish signing in, instead of being lost.
// Generic over the user type so it stays free of Firebase and testable.

export type AuthedAction<U> = (user: U) => Promise<void> | void

export interface PendingAuthAction<U> {
  set: (action: AuthedAction<U>) => void
  clear: () => void
  has: () => boolean
  /** Runs and clears the held action. Never throws: a failing action must
   *  not block sign-in, and actions report their own errors. */
  flush: (user: U) => Promise<void>
}

export function createPendingAuthAction<U>(): PendingAuthAction<U> {
  let action: AuthedAction<U> | null = null

  return {
    set(next) {
      action = next
    },
    clear() {
      action = null
    },
    has() {
      return action !== null
    },
    async flush(user) {
      const current = action
      action = null
      if (!current) return
      try {
        await current(user)
      } catch (error) {
        console.error('Pending action failed after sign-in:', error)
      }
    },
  }
}
