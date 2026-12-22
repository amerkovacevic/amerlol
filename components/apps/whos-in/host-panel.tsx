"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { GameForm } from "@/components/apps/whos-in/game-form"
import { attempt, ShareButtons } from "@/components/apps/whos-in/shared"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  cleanName,
  drawTeams,
  groupTeams,
  LIMITS,
  nameTaken,
  type Game,
  type Player,
} from "@/lib/apps/whos-in"
import { addPlayer, deleteGame, updateGame } from "@/lib/whos-in/games"

interface HostPanelProps {
  game: Game
  players: Player[]
  playing: Player[]
  over: boolean
}

/** Everything only the person who made the game can do. */
export function HostPanel({ game, players, playing, over }: HostPanelProps) {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [dialog, setDialog] = React.useState<"edit" | "cancel" | "delete" | null>(null)
  const live = !game.cancelled && !over

  const run = async (action: string, change: () => Promise<unknown>) => {
    setBusy(true)
    const done = await attempt(action, change)
    setBusy(false)
    if (done) setDialog(null)
    return done
  }

  const add = async (event: React.FormEvent) => {
    event.preventDefault()
    const chosen = cleanName(name)
    if (!chosen) return
    if (nameTaken(chosen, players)) return toast.error(`${chosen} is already on the list`)
    if (await run(`add ${chosen}`, () => addPlayer(game.id, chosen, game.hostId))) setName("")
  }

  const drawn = Object.keys(game.teams).length > 0
  const groups = groupTeams(playing, game.teams, game.teamCount)
  const sizes = groups.teams.map((team) => team.length)
  const stale = drawn && (groups.unassigned.length > 0 || Math.max(...sizes) - Math.min(...sizes) > 1)

  return (
    <section aria-labelledby="host-title" className="rounded-3xl bg-card p-6 sm:p-8">
      <h2 id="host-title" className="text-2xl font-extrabold">
        You&apos;re running this
      </h2>
      {live && (
        <>
          <div className="mt-4">
            <ShareButtons game={game} />
          </div>
          {game.teamCount > 0 && (
            <div className="mt-6 border-t pt-5">
              {stale && <p className="mb-3 font-bold">The list changed since you drew teams.</p>}
              <Button
                variant={drawn && !stale ? "outline" : "default"}
                disabled={busy || playing.length < game.teamCount}
                onClick={() =>
                  run("draw teams", () =>
                    updateGame(game.id, {
                      teams: drawTeams(
                        playing.map((player) => player.id),
                        game.teamCount
                      ),
                    })
                  )
                }
              >
                {drawn ? "Draw teams again" : "Draw teams"}
              </Button>
              {!drawn && (
                <p className="mt-2 text-muted-foreground">Random and even. Everyone sees them right away.</p>
              )}
            </div>
          )}
          <form onSubmit={add} className="mt-6 border-t pt-5">
            <Label htmlFor="whos-in-add">Add someone who won&apos;t tap the link</Label>
            <div className="mt-2 flex gap-2">
              <Input
                id="whos-in-add"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={LIMITS.name}
                autoComplete="off"
              />
              <Button type="submit" className="h-11" disabled={busy || !name.trim()}>
                Add
              </Button>
            </div>
          </form>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t pt-5">
        {live && (
          <>
            <button type="button" className="link" onClick={() => setDialog("edit")}>
              Change the details
            </button>
            <button type="button" className="link" onClick={() => setDialog("cancel")}>
              Call it off
            </button>
          </>
        )}
        {game.cancelled && !over && (
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => run("bring it back", () => updateGame(game.id, { cancelled: false }))}
          >
            Never mind, it&apos;s on
          </button>
        )}
        {!live && (
          <button type="button" className="link text-destructive" onClick={() => setDialog("delete")}>
            Delete it
          </button>
        )}
      </div>

      <Dialog open={dialog === "edit"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Change the details</DialogTitle>
            <DialogDescription>
              Everyone with the link sees it right away. Nobody gets notified, so tell the chat.
            </DialogDescription>
          </DialogHeader>
          <GameForm
            game={game}
            submitLabel="Save"
            onSubmit={async (details) => {
              // A different number of teams makes the old draw meaningless.
              await updateGame(game.id, {
                ...details,
                ...(details.teamCount !== game.teamCount ? { teams: {} } : {}),
              })
              setDialog(null)
            }}
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={dialog === "cancel" || dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialog === "delete" ? "Delete it for good?" : "Call it off?"}</DialogTitle>
            <DialogDescription className="text-base">
              {dialog === "delete"
                ? "The game and everyone's answers are gone, and the link stops working."
                : "The page will say it's off. You can bring it back, and the list stays as it is."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-3">
            {dialog === "delete" ? (
              <Button
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  if (await run("delete the game", () => deleteGame(game.id))) router.push("/a/whos-in/")
                }}
              >
                Delete it
              </Button>
            ) : (
              <Button
                disabled={busy}
                onClick={() => run("call it off", () => updateGame(game.id, { cancelled: true }))}
              >
                Call it off
              </Button>
            )}
            <Button variant="outline" onClick={() => setDialog(null)}>
              Keep it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
