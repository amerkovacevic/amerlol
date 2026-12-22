"use client"

import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { LIMITS, TEAM_COUNTS, type GameDetails } from "@/lib/apps/whos-in"
import { toInputValue } from "@/lib/dates"
import { getDataErrorMessage, logUnexpectedError } from "@/lib/firebase/user-facing-errors"

interface GameFormProps {
  /** The game being edited; leave out to start a new one. */
  game?: GameDetails
  defaults?: { spots: number; hostPlays: boolean }
  submitLabel: string
  onSubmit: (details: GameDetails, hostPlays: boolean) => Promise<void>
}

export function GameForm({ game, defaults, submitLabel, onSubmit }: GameFormProps) {
  const [title, setTitle] = React.useState(game?.title ?? "")
  const [startsAt, setStartsAt] = React.useState(game ? toInputValue(game.startsAt) : "")
  const [place, setPlace] = React.useState(game?.place ?? "")
  const [spots, setSpots] = React.useState(String(game?.spots ?? defaults?.spots ?? 10))
  const [teamCount, setTeamCount] = React.useState(String(game?.teamCount ?? 2))
  const [note, setNote] = React.useState(game?.note ?? "")
  const [hostPlays, setHostPlays] = React.useState(defaults?.hostPlays ?? false)
  const [saving, setSaving] = React.useState(false)
  const id = React.useId()

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const start = new Date(startsAt)
    if (!title.trim()) return toast.error("Give it a name first")
    if (Number.isNaN(start.getTime())) return toast.error("Pick a day and time")
    if (!game && start.getTime() < Date.now()) return toast.error("That time already happened")

    setSaving(true)
    try {
      await onSubmit(
        {
          title: title.trim(),
          startsAt: start,
          place: place.trim(),
          spots: Number(spots),
          teamCount: Number(teamCount),
          note: note.trim(),
        },
        hostPlays
      )
    } catch (error) {
      logUnexpectedError("whos-in:save", error)
      toast.error(getDataErrorMessage(error, "save the game"))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={`${id}-title`}>What are we doing?</Label>
        <Input
          id={`${id}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Thursday soccer"
          maxLength={LIMITS.title}
          autoComplete="off"
          required
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-when`}>When</Label>
          <Input
            id={`${id}-when`}
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-place`}>Where</Label>
          <Input
            id={`${id}-place`}
            value={place}
            onChange={(event) => setPlace(event.target.value)}
            placeholder="The usual field"
            maxLength={LIMITS.place}
            autoComplete="off"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-spots`}>How many people</Label>
          <Input
            id={`${id}-spots`}
            type="number"
            inputMode="numeric"
            min={LIMITS.minSpots}
            max={LIMITS.maxSpots}
            step={1}
            value={spots}
            onChange={(event) => setSpots(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-teams`}>Teams</Label>
          <Select value={teamCount} onValueChange={setTeamCount}>
            <SelectTrigger id={`${id}-teams`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TEAM_COUNTS.map((count) => (
                <SelectItem key={count} value={String(count)}>
                  {count ? `${count} teams` : "No teams"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-note`}>Anything else</Label>
        <Textarea
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Bring a light and a dark shirt"
          maxLength={LIMITS.note}
        />
      </div>
      {!game && (
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="h-5 w-5 accent-primary"
            checked={hostPlays}
            onChange={(event) => setHostPlays(event.target.checked)}
          />
          I&apos;m playing too
        </label>
      )}
      <Button type="submit" size="lg" disabled={saving}>
        {saving ? "Saving…" : submitLabel}
      </Button>
    </form>
  )
}
