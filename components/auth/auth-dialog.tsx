"use client"

import * as React from "react"
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { isUsernameTaken, saveProfile, useSignUpUsername } from "@/components/auth/profile-provider"
import { UsernameField } from "@/components/auth/username-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getUsernameError, USERNAME_TAKEN_CODE, USERNAME_TAKEN_MESSAGE } from "@/lib/account/username"
import { auth } from "@/lib/firebase/config"
import { getAuthErrorMessage, getErrorCode, logUnexpectedError } from "@/lib/firebase/user-facing-errors"

type AuthMode = "signin" | "signup"

interface AuthDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AuthDialog({ open, onOpenChange }: AuthDialogProps) {
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [loading, setLoading] = React.useState(false)
  const [authMode, setAuthMode] = React.useState<AuthMode>("signin")
  const [username, setUsername] = React.useState("")
  const [usernameError, setUsernameError] = React.useState("")
  const { setSignUp } = useSignUpUsername()
  const signingUp = authMode === "signup"

  const close = () => {
    setEmail("")
    setPassword("")
    setUsername("")
    setUsernameError("")
    setAuthMode("signin")
    onOpenChange(false)
  }

  const run = async (action: () => Promise<unknown>, success: string) => {
    setLoading(true)
    try {
      await action()
      toast.success(success)
      close()
    } catch (error) {
      logUnexpectedError("auth", error)
      // Firebase messages are technical; show a clear next step instead.
      toast.error(getAuthErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  const createAccount = async () => {
    // Announced before the account exists so the username prompt doesn't flash up while this saves.
    setSignUp({ username, saving: true })
    let created = false
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email, password)
      created = true
      await saveProfile(user.uid, { username, email: user.email || email })
      setSignUp({ username, saving: false, savedFor: user.uid })
    } catch (error) {
      if (!created) {
        setSignUp(null)
        throw error
      }
      // The account is fine; the username prompt takes over with what they typed.
      logUnexpectedError("auth:username", error)
      const taken = getErrorCode(error) === USERNAME_TAKEN_CODE
      setSignUp({ username, saving: false, error: taken ? USERNAME_TAKEN_MESSAGE : undefined })
    }
  }

  const handleEmailSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!signingUp) {
      void run(() => signInWithEmailAndPassword(auth, email, password), "Signed in successfully")
      return
    }
    const invalid = getUsernameError(username)
    if (invalid) {
      setUsernameError(invalid)
      return
    }
    setLoading(true)
    // If this check can't run, saving the username still enforces it.
    if (await isUsernameTaken(username).catch(() => false)) {
      setLoading(false)
      setUsernameError(USERNAME_TAKEN_MESSAGE)
      return
    }
    void run(createAccount, "Account created successfully")
  }

  const handleGoogleSignIn = () =>
    void run(() => signInWithPopup(auth, new GoogleAuthProvider()), "Signed in with Google successfully")

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{signingUp ? "Create your account" : "Sign in"}</DialogTitle>
          <DialogDescription>
            {signingUp
              ? "Pick the username people will see across amer.lol. You can change it later."
              : "Welcome back to amer.lol."}
          </DialogDescription>
        </DialogHeader>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={handleGoogleSignIn}
          disabled={loading}
        >
          <GoogleIcon />
          Continue with Google
        </Button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" aria-hidden="true" />
          or use your email
          <span className="h-px flex-1 bg-border" aria-hidden="true" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {signingUp && (
            <UsernameField
              id="signup-username"
              value={username}
              error={usernameError}
              onChange={(next) => {
                setUsername(next)
                setUsernameError("")
              }}
              disabled={loading}
              autoFocus
            />
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={loading}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={signingUp ? "new-password" : "current-password"}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={loading}
              minLength={6}
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {signingUp
              ? loading
                ? "Creating account…"
                : "Create account"
              : loading
                ? "Signing in…"
                : "Sign in"}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {signingUp ? "Already have an account?" : "New here?"}{" "}
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            onClick={() => {
              setAuthMode(signingUp ? "signin" : "signup")
              setUsernameError("")
            }}
            disabled={loading}
          >
            {signingUp ? "Sign in" : "Create an account"}
          </Button>
        </p>
      </DialogContent>
    </Dialog>
  )
}

function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="currentColor"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="currentColor"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="currentColor"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}
