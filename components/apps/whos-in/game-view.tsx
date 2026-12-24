"use client"

import * as React from "react"
import Link from "next/link"
import { X } from "lucide-react"
import { AnswerPanel } from "@/components/apps/whos-in/answer-panel"
import { HostPanel } from "@/components/apps/whos-in/host-panel"
import { ShareGame } from "@/components/apps/whos-in/shared"
import { useAuth } from "@/components/auth/auth-provider"
import {
  formatStart,
  groupTeams,
  isOver,
  splitRoster,
  TEAM_NAMES,
  type Game,
  type Player,
} from "@/lib/apps/whos-in"
import { attempt } from "@/lib/attempt"
import { logUnexpectedError } from "@/lib/firebase/user-facing-errors"
import { removePlayer, watchGame } from "@/lib/whos-in/games"

export function GameView({ gameId }: { gameId: string }) {
  const { user, loading: authLoading } = useAuth()
  const [game, setGame] = React.useState<Game | null>()
  const [players, setPlayers] = React.useState<Player[]>()
  const [failed, setFailed] = React.useState(false)
  const [now] = React.useState(Date.now)

  React.useEffect(
    () =>
      watchGame(gameId, setGame, setPlayers, (error) => {
        logUnexpectedError("whos-in:watch", error)
        setFailed(true)
      }),
    [gameId]
  )

  if (failed || game === null) {
    return (
      <Message title={failed ? "That didn't load." : "This game is gone."}>
        {failed
          ? "Check your connection and refresh the page."
          : "Whoever made it deleted it, or the link got cut off when it was pasted."}
      </Message>
    )
  }
  if (!game || !players || authLoading) {
    return (
      <p data-invite role="status" className="py-20 text-lg text-muted-foreground">
        Seeing who&apos;s in…
      </p>
    )
  }

  const roster = splitRoster(players, game.spots)
  const isHost = user?.uid === game.hostId
  const over = isOver(game, now)
  const open = game.spots - roster.playing.length

  return (
    <div data-invite className="pt-4 sm:pt-8">
      <h1 className="wrap-break-word text-[2.6rem] font-black leading-[1.02] sm:text-6xl sm:leading-none">
        {game.title}
      </h1>
      <p className="mt-4 text-xl font-bold">
        {formatStart(game.startsAt)}
        {game.place && <span className="block wrap-break-word">{game.place}</span>}
      </p>
      {game.note && <p className="mt-3 max-w-152 whitespace-pre-line wrap-break-word text-lg">{game.note}</p>}
      <p className="mt-3 text-muted-foreground">Set up by {game.hostName}</p>

      <div className="mt-8 grid items-start gap-x-14 gap-y-10 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
        <div className="order-2 lg:order-1">
          <section aria-labelledby="roster-title">
            <h2 id="roster-title" className="text-3xl font-extrabold">
              {roster.playing.length} of {game.spots} in
            </h2>
            <Roster game={game} playing={roster.playing} open={open} me={user?.uid} isHost={isHost} />
          </section>
          {roster.waiting.length > 0 && (
            <NameList
              title="Waitlist"
              players={roster.waiting}
              me={user?.uid}
              game={game}
              isHost={isHost}
              numbered
            />
          )}
          {roster.out.length > 0 && (
            <NameList title="Can't make it" players={roster.out} me={user?.uid} game={game} isHost={isHost} />
          )}
        </div>
        <div className="order-1 space-y-5 lg:order-2">
          {game.cancelled || over ? (
            <div className="rounded-3xl bg-deep p-6 text-deep-foreground sm:p-8">
              <h2 className="text-3xl font-extrabold">{game.cancelled ? "It's off." : "Already played."}</h2>
              <p className="mt-2 text-lg">
                {game.cancelled ? `${game.hostName} called it off.` : "Hope you won."}
              </p>
            </div>
          ) : (
            <AnswerPanel game={game} players={players} roster={roster} />
          )}
          {isHost ? (
            <HostPanel game={game} players={players} playing={roster.playing} over={over} />
          ) : (
            !game.cancelled && !over && <ShareGame game={game} quiet />
          )}
        </div>
      </div>
    </div>
  )
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div data-invite className="py-16">
      <h1 className="text-4xl font-black sm:text-6xl">{title}</h1>
      <p className="mt-4 text-xl">{children}</p>
      <Link href="/a/whos-in/" className="link mt-6 inline-block text-lg">
        Start your own
      </Link>
    </div>
  )
}

interface PeopleProps {
  game: Game
  me?: string
  isHost: boolean
}

const SHOWN_OPEN_SPOTS = 12

function Roster({ game, playing, open, me, isHost }: PeopleProps & { playing: Player[]; open: number }) {
  const drawn = game.teamCount > 0 && Object.keys(game.teams).length > 0
  if (drawn) {
    const { teams, unassigned } = groupTeams(playing, game.teams, game.teamCount)
    return (
      <div className="mt-5 grid gap-x-6 gap-y-7 sm:grid-cols-2">
        {teams.map((team, index) => (
          <div key={TEAM_NAMES[index]}>
            <h3 className="mb-2 text-xl font-extrabold">{TEAM_NAMES[index]}</h3>
            <ul className="grid gap-1.5">
              {team.map((player) => (
                <Spot key={player.id} player={player} game={game} me={me} isHost={isHost} />
              ))}
            </ul>
          </div>
        ))}
        {unassigned.length > 0 && (
          <div>
            <h3 className="mb-2 text-xl font-extrabold">No team yet</h3>
            <ul className="grid gap-1.5">
              {unassigned.map((player) => (
                <Spot key={player.id} player={player} game={game} me={me} isHost={isHost} />
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }
  return (
    <ol className="mt-5 grid grid-cols-1 gap-1.5 min-[400px]:grid-cols-2">
      {playing.map((player) => (
        <Spot key={player.id} player={player} game={game} me={me} isHost={isHost} />
      ))}
      {Array.from({ length: Math.min(open, SHOWN_OPEN_SPOTS) }, (_, index) => (
        <li
          key={index}
          className="flex min-h-14 items-center rounded-xl border-2 border-dashed border-input px-4 text-muted-foreground"
        >
          Open
        </li>
      ))}
    </ol>
  )
}

function Spot({ player, game, me, isHost }: PeopleProps & { player: Player }) {
  const mine = player.id === me
  return (
    <li
      className={`flex min-h-14 items-center justify-between gap-2 rounded-xl py-1.5 pl-4 pr-1.5 text-lg font-bold ${
        mine ? "bg-primary text-primary-foreground" : "bg-tint text-tint-foreground"
      }`}
    >
      <span className="min-w-0 wrap-break-word">
        {player.name}
        {mine && <span className="font-normal"> (you)</span>}
      </span>
      {isHost && !mine && <RemoveButton game={game} player={player} />}
    </li>
  )
}

function NameList({
  title,
  players,
  me,
  game,
  isHost,
  numbered = false,
}: PeopleProps & { title: string; players: Player[]; numbered?: boolean }) {
  const List = numbered ? "ol" : "ul"
  return (
    <section className="mt-9">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <List className="mt-2">
        {players.map((player, index) => (
          <li key={player.id} className="flex min-h-11 items-center gap-3 border-b text-lg last:border-b-0">
            {numbered && <span className="w-5 text-muted-foreground">{index + 1}</span>}
            <span className="min-w-0 flex-1 wrap-break-word">
              {player.name}
              {player.id === me && " (you)"}
            </span>
            {isHost && player.id !== me && <RemoveButton game={game} player={player} />}
          </li>
        ))}
      </List>
    </section>
  )
}

function RemoveButton({ game, player }: { game: Game; player: Player }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${player.name}`}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-black/10 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
      onClick={() => attempt(`remove ${player.name}`, () => removePlayer(game.id, player.id))}
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}
