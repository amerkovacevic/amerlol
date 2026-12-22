"use client"

import * as React from "react"
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from "firebase/auth"
import { auth } from "@/lib/firebase/config"

interface AuthContextType {
  /** Any Firebase identity, including the anonymous one a guest gets when answering a Who's In link. */
  user: User | null
  /** The registered account. Anonymous guests count as signed out everywhere in the UI. */
  account: User | null
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(
    () =>
      onAuthStateChanged(
        auth,
        (nextUser) => {
          setUser(nextUser)
          setLoading(false)
        },
        () => {
          setUser(null)
          setLoading(false)
        }
      ),
    []
  )

  const signOut = React.useCallback(() => firebaseSignOut(auth), [])

  const value = React.useMemo(
    () => ({
      user,
      account: user && !user.isAnonymous ? user : null,
      loading,
      signOut,
    }),
    [user, loading, signOut]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = React.useContext(AuthContext)
  if (context === undefined) throw new Error("useAuth must be used within an AuthProvider")
  return context
}
