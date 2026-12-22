"use client"

import * as React from "react"
import { useAuth } from "./auth-provider"
import { AuthDialog } from "./auth-dialog"
import { Button } from "@/components/ui/button"

export function SignInReminder() {
  const { user, loading } = useAuth()
  const [open, setOpen] = React.useState(false)
  if (loading || (user && !user.isAnonymous)) return null

  return (
    <aside aria-label="Account benefits" className="flex flex-wrap items-baseline gap-x-1.5">
      <p className="text-muted-foreground">Want your settings everywhere?</p>
      <Button variant="link" className="h-auto whitespace-normal p-0" onClick={() => setOpen(true)}>
        Sign in
      </Button>
      <AuthDialog open={open} onOpenChange={setOpen} />
    </aside>
  )
}
