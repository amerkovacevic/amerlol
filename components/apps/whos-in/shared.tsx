import { ShareButtons } from "@/components/apps/share-buttons"
import { formatStart, type Game } from "@/lib/apps/whos-in"

export const gamePath = (gameId: string) => `/a/whos-in/?g=${encodeURIComponent(gameId)}`

export function ShareGame({ game, quiet }: { game: Game; quiet?: boolean }) {
  return (
    <ShareButtons
      path={gamePath(game.id)}
      text={`${game.title}, ${formatStart(game.startsAt)}. You in?`}
      quiet={quiet}
    />
  )
}
