"use client"

import * as React from "react"
import { AtSign } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { normalizeUsernameInput, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "@/lib/account/username"

interface UsernameFieldProps {
  id: string
  value: string
  error: string
  onChange: (username: string) => void
  disabled?: boolean
  autoFocus?: boolean
}

/** The @username input shared by sign-up and the username prompt. */
export function UsernameField({ id, value, error, onChange, disabled, autoFocus }: UsernameFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Username</Label>
      <div className="relative">
        <AtSign
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(normalizeUsernameInput(event.target.value))}
          className="pl-9"
          placeholder="your_name"
          // Not "username": browsers fill that with the email used to sign in.
          autoComplete="nickname"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          // Pasted emails are longer than a username, so length is enforced by normalizing.
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
          disabled={disabled}
        />
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {USERNAME_MIN_LENGTH}–{USERNAME_MAX_LENGTH} characters: letters, numbers and underscores.
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
