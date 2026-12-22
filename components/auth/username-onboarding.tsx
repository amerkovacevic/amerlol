"use client"

import * as React from "react"
import { AtSign, Loader2 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { saveProfile, useProfile, useSignUpUsername } from "@/components/auth/profile-provider"
import { UsernameField } from "@/components/auth/username-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  getUsernameError,
  suggestUsername,
  USERNAME_TAKEN_CODE,
  USERNAME_TAKEN_MESSAGE,
} from "@/lib/account/username"
import { getErrorCode } from "@/lib/firebase/user-facing-errors"

/** Asks for a username when an account has none: Google sign-ups, or a sign-up whose save failed. */
export function UsernameOnboarding() {
  const { account: user } = useAuth()
  const profile = useProfile()
  const { signUp } = useSignUpUsername()
  // null until the person types, so the suggestion tracks the account until then.
  const [draft, setDraft] = React.useState<string | null>(null)
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [savedFor, setSavedFor] = React.useState<string | null>(null)

  const username =
    draft ?? ((!signUp?.savedFor && signUp?.username) || suggestUsername(user?.displayName, user?.email))
  const open = Boolean(
    user &&
      !signUp?.saving &&
      signUp?.savedFor !== user.uid &&
      savedFor !== user.uid &&
      (profile.status === "ready" || profile.status === "error") &&
      !profile.username
  )

  const saveUsername = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user) return

    const validationError = getUsernameError(username)
    if (validationError) {
      setError(validationError)
      return
    }

    setSaving(true)
    setError("")
    try {
      await saveProfile(user.uid, {
        username,
        email: user.email || "",
        ...(user.displayName ? { displayName: user.displayName } : {}),
      })
      setSavedFor(user.uid)
    } catch (cause) {
      setError(
        getErrorCode(cause) === USERNAME_TAKEN_CODE
          ? USERNAME_TAKEN_MESSAGE
          : "We couldn't save your username. Please try again."
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <div className="mb-2 grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary">
            <AtSign className="h-5 w-5" aria-hidden="true" />
          </div>
          <DialogTitle>Choose your @username</DialogTitle>
          <DialogDescription>
            This is how you’ll appear across amer.lol. You can change it later in Account Settings.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={saveUsername} className="space-y-4">
          <UsernameField
            id="first-username"
            value={username}
            error={error || (draft === null && signUp?.error) || ""}
            onChange={(next) => {
              setDraft(next)
              setError("")
            }}
            disabled={saving}
            autoFocus
          />
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving username…
              </>
            ) : (
              "Continue"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
