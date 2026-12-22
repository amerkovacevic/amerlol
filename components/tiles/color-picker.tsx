"use client"

import * as React from "react"
import { toast } from "sonner"
import { useAccentColor } from "@/components/accent-color-provider"
import { useHydrated } from "@/lib/hooks/use-hydrated"
import { THEME_COLORS } from "@/lib/theme-colors"
import { cn } from "@/lib/utils"

/** Repaints the whole site. Remembered on this device, and on the account when signed in. */
export function ColorPicker({ size = "large", className }: { size?: "large" | "small"; className?: string }) {
  const { color, saving, setColor } = useAccentColor()
  const name = React.useId()
  // The stored color is only known in the browser.
  const hydrated = useHydrated()

  return (
    <fieldset
      disabled={!hydrated || saving}
      className={cn("flex", size === "large" ? "gap-1.5" : "gap-1", className)}
    >
      <legend className="sr-only">Site color</legend>
      {THEME_COLORS.map((option) => (
        <label key={option.id} title={option.label} className="relative block flex-1 cursor-pointer">
          <input
            type="radio"
            name={name}
            value={option.id}
            checked={hydrated && color === option.id}
            onChange={() => setColor(option.id).catch(() => toast.error("Your color could not be saved"))}
            className="peer sr-only"
          />
          <span
            className={cn(
              "grid place-items-center text-white peer-focus-visible:ring-4 peer-focus-visible:ring-ring [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100",
              size === "large"
                ? "h-24 rounded-xl [&>svg]:h-9 [&>svg]:w-9"
                : "h-8 w-8 rounded-md [&>svg]:h-4 [&>svg]:w-4"
            )}
            style={{ backgroundColor: option.hex }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
              <path d="M4 13 L10 19 L20 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="sr-only">{option.label}</span>
        </label>
      ))}
    </fieldset>
  )
}
