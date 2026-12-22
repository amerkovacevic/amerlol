"use client"

import * as React from "react"
import { toast } from "sonner"
import { attempt } from "@/components/apps/whos-in/shared"
import { useAuth } from "@/components/auth/auth-provider"
import { useProfile } from "@/components/auth/profile-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  cleanName,
  LIMITS,
  nameTaken,
  ordinal,
  type Game,
  type Player,
  type splitRoster,
} from "@/lib/apps/whos-in"
import { readStorage, writeStorage } from "@/lib/storage"
import { answer } from "@/lib/whos-in/games"

const NAME_KEY = "amerlol:whos-in-name"

interface AnswerPanelProps {
  game: Game
  players: Player[]
  roster: ReturnType<typeof splitRoster>
}

/** The question the whole page exists for. */
export function AnswerPanel({ game, players, roster }: AnswerPanelProps) {
  const { user, account } = useAuth()
  const { username } = useProfile()
  const [typed, setTyped] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [remembered] = React.useState(() => readStorage(NAME_KEY) ?? "")

  const me = players.find((player) => player.id === user?.uid)
  const spot = roster.playing.findIndex((player) => player.id === me?.id) + 1
  const place = roster.waiting.findIndex((player) => player.id === me?.id) + 1
  const full = roster.playing.length >= game.spots
  const name = typed ?? (remembered || account?.displayName || username || "").slice(0, LIMITS.name)

  const reply = async (going: boolean) => {
    const chosen = me?.name ?? cleanName(name)
    if (!chosen) return toast.error("Put your name down first")
    if (!me && nameTaken(chosen, players))
      return toast.error(`There's already a ${chosen}. Add your last initial.`)
    setSaving(true)
    const saved = await attempt("save your answer", () => answer(game.id, chosen, going))
    if (saved && !me) writeStorage(NAME_KEY, chosen)
    setSaving(false)
    setConfirming(false)
  }

  if (!me) {
    return (
      <form
        className="rounded-3xl bg-primary p-6 text-primary-foreground sm:p-8"
        onSubmit={(event) => {
          event.preventDefault()
          reply(true)
        }}
      >
        <h2 className="text-4xl font-black">You in?</h2>
        <Label htmlFor="whos-in-name" className="mt-5 block text-base">
          Your name
        </Label>
        <Input
          id="whos-in-name"
          value={name}
          onChange={(event) => setTyped(event.target.value)}
          maxLength={LIMITS.name}
          autoComplete="given-name"
          className="mt-2 h-14 border-transparent text-lg text-foreground"
        />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button
            type="submit"
            disabled={saving}
            className="h-14 bg-card text-lg text-card-foreground hover:brightness-95"
          >
            {full ? "Waitlist me" : "I'm in"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            className="h-14 border-primary-foreground text-lg hover:border-primary-foreground hover:bg-primary-foreground/10"
            onClick={() => reply(false)}
          >
            Can&apos;t
          </Button>
        </div>
        {full && (
          <p className="mt-4">It&apos;s full, but people always bail. You&apos;ll move up if they do.</p>
        )}
      </form>
    )
  }

  const status = spot
    ? { title: "You're in.", text: `You've got spot ${spot} of ${game.spots}.` }
    : place
      ? {
          title: `You're ${ordinal(place)} in line.`,
          text: "If someone drops out you move up on your own. Check back here to see.",
        }
      : {
          title: "You're out.",
          text: full ? "It's full now, but there's a waitlist." : "There's still room, though.",
        }

  return (
    <div
      className={
        me.going
          ? "rounded-3xl bg-primary p-6 text-primary-foreground sm:p-8"
          : "rounded-3xl bg-card p-6 text-card-foreground sm:p-8"
      }
    >
      <div role="status">
        <h2 className="text-4xl font-black">{status.title}</h2>
        <p className="mt-2 text-lg">{status.text}</p>
      </div>
      {me.going ? (
        <Button
          variant="outline"
          className="mt-5 border-primary-foreground hover:border-primary-foreground hover:bg-primary-foreground/10"
          disabled={saving}
          onClick={() => setConfirming(true)}
        >
          I can&apos;t make it anymore
        </Button>
      ) : (
        <Button className="mt-5" size="lg" disabled={saving} onClick={() => reply(true)}>
          {full ? "Waitlist me" : "Fine, I'm in"}
        </Button>
      )}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Bailing?</DialogTitle>
            <DialogDescription className="text-base">
              {roster.waiting.length > 0 && spot ? `Your spot goes to ${roster.waiting[0].name}. ` : ""}
              If you change your mind, you go to the back of the line.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-3">
            <Button disabled={saving} onClick={() => reply(false)}>
              Yeah, I&apos;m out
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Never mind
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
