"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { GameForm } from "@/components/apps/whos-in/game-form"
import { GameView } from "@/components/apps/whos-in/game-view"
import { gamePath } from "@/components/apps/whos-in/shared"
import { useAppSettings, useSettingsContext } from "@/components/apps/settings-provider"
import { AuthDialog } from "@/components/auth/auth-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { useProfile } from "@/components/auth/profile-provider"
import { Button } from "@/components/ui/button"
import { cleanName, formatStart, isOver, type Game } from "@/lib/apps/whos-in"
import { useAsync } from "@/lib/hooks/use-async"
import { createGame, loadHostedGames } from "@/lib/whos-in/games"

export function WhosInMain() {
  const gameId = useSearchParams()?.get("g")
  // Anything with a slash would point at a different database path.
  if (gameId) return <GameView key={gameId} gameId={gameId.replaceAll("/", "")} />
  return <Home />
}

function Home() {
  const { account, loading } = useAuth()
  const { username } = useProfile()
  const { loading: settingsLoading } = useSettingsContext()
  const settings = useAppSettings("whos-in")
  const router = useRouter()
  const [authOpen, setAuthOpen] = React.useState(false)

  if (loading || (account && settingsLoading)) {
    return (
      <p role="status" className="text-muted-foreground">
        One second…
      </p>
    )
  }

  if (!account) {
    return (
      <div className="max-w-2xl">
        <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl sm:leading-10">
          You sign in. Everyone else just taps a link.
        </h2>
        <p className="mt-4 text-lg leading-relaxed">
          Say when, where and how many. Drop the link in the group chat, and people put their name down or
          bail. When someone drops out, the next person on the waitlist gets the spot.
        </p>
        <Button size="lg" className="mt-6" onClick={() => setAuthOpen(true)}>
          Sign in to start a game
        </Button>
        <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
      </div>
    )
  }

  const host = { uid: account.uid, name: cleanName(account.displayName || username || "The host") }

  return (
    <div className="grid items-start gap-x-14 gap-y-12 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
      <section aria-labelledby="new-game">
        <h2 id="new-game" className="mb-6 text-3xl font-extrabold">
          Start a game
        </h2>
        <GameForm
          submitLabel="Get the link"
          defaults={{ spots: settings.defaultSpots, hostPlays: settings.hostPlays }}
          onSubmit={async (details, hostPlays) =>
            router.push(gamePath(await createGame(host, details, hostPlays)))
          }
        />
      </section>
      <HostedGames uid={account.uid} />
    </div>
  )
}

function HostedGames({ uid }: { uid: string }) {
  const { data: games, error, reload } = useAsync(uid, () => loadHostedGames(uid))
  const [now] = React.useState(Date.now)
  const upcoming = games?.filter((game) => !isOver(game, now)).reverse() ?? []
  const past = games?.filter((game) => isOver(game, now)) ?? []

  return (
    <section aria-labelledby="your-games" className="rounded-3xl bg-card p-6">
      <h2 id="your-games" className="text-2xl font-extrabold">
        Your games
      </h2>
      {error ? (
        <p role="alert" className="mt-3">
          Your games didn&apos;t load.{" "}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      ) : !games ? (
        <p role="status" className="mt-3 text-muted-foreground">
          Loading…
        </p>
      ) : (
        <>
          {upcoming.length ? (
            <GameList games={upcoming} />
          ) : (
            <p className="mt-3 text-muted-foreground">Nothing coming up.</p>
          )}
          {past.length > 0 && (
            <>
              <h3 className="mt-6 font-bold">Already played</h3>
              <GameList games={past} />
            </>
          )}
        </>
      )}
    </section>
  )
}

function GameList({ games }: { games: Game[] }) {
  return (
    <ul className="mt-2">
      {games.map((game) => (
        <li key={game.id} className="border-b py-3 last:border-b-0">
          <Link href={gamePath(game.id)} className="link wrap-break-word text-lg">
            {game.title}
          </Link>
          <p className="text-muted-foreground">
            {formatStart(game.startsAt)}
            {game.cancelled && ". Called off"}
          </p>
        </li>
      ))}
    </ul>
  )
}
