'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { syncUserToDatabase } from '@/actions/user'
import { AuthedAction, createPendingAuthAction } from '@/lib/pendingAuthAction'
import { AuthModal, AuthMode } from '@/components/auth/AuthModal'

interface AuthContextType {
  user: User | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
  /** Opens the shared sign-in modal from anywhere in the app */
  openAuthModal: (mode?: AuthMode) => void
  /** Runs the action now if signed in; otherwise opens the sign-in modal
   *  and runs it once sign-in succeeds. Dismissing the modal drops it. */
  requireAuth: (action: AuthedAction<User>) => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [modalMode, setModalMode] = useState<AuthMode | null>(null)
  const pending = useRef(createPendingAuthAction<User>())

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      // Finish the action the user signed in for *before* publishing the
      // user: publishing makes pages refetch, and they must see its result
      if (nextUser) await pending.current.flush(nextUser)
      else pending.current.clear()

      setUser(nextUser)
      setLoading(false)

      if (nextUser) {
        // The server reads uid, email and profile from the verified token
        await syncUserToDatabase(await nextUser.getIdToken())
      }
    })

    return unsubscribe
  }, [])

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password)
  }

  const signUp = async (email: string, password: string) => {
    await createUserWithEmailAndPassword(auth, email, password)
  }

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, new GoogleAuthProvider())
  }

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email)
  }

  const signOut = async () => {
    await firebaseSignOut(auth)
  }

  const openAuthModal = useCallback((mode: AuthMode = 'signin') => {
    setModalMode(mode)
  }, [])

  const requireAuth = useCallback(
    async (action: AuthedAction<User>) => {
      if (user) {
        await action(user)
        return
      }
      pending.current.set(action)
      setModalMode('signin')
    },
    [user]
  )

  // Closing after a successful sign-in keeps the pending action (the auth
  // listener runs it); only a user dismissal drops it
  const closeModal = useCallback((reason: 'success' | 'dismissed') => {
    if (reason === 'dismissed') pending.current.clear()
    setModalMode(null)
  }, [])

  const value: AuthContextType = {
    user,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    resetPassword,
    signOut,
    openAuthModal,
    requireAuth,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
      {/* Unmounted while closed, so each opening starts with empty fields */}
      {modalMode && <AuthModal initialMode={modalMode} onClose={closeModal} />}
    </AuthContext.Provider>
  )
}
