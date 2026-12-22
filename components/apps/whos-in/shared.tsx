"use client"

import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { formatStart, type Game } from "@/lib/apps/whos-in"
import { copyText } from "@/lib/browser"

export const gamePath = (gameId: string) => `/a/whos-in/?g=${encodeURIComponent(gameId)}`

/** `quiet` keeps the buttons from competing with the answer buttons above them. */
export function ShareButtons({ game, quiet = false }: { game: Game; quiet?: boolean }) {
  const link = () => window.location.origin + gamePath(game.id)
  const share = async () => {
    try {
      await navigator.share({ text: `${game.title}, ${formatStart(game.startsAt)}. You in?`, url: link() })
    } catch (error) {
      // Closing the share sheet is not an error.
      if ((error as Error).name !== "AbortError") toast.error("That didn't share. Copy the link instead.")
    }
  }
  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant={quiet ? "outline" : "default"}
        onClick={() => copyText(link(), "Link copied. Go bother the group chat.")}
      >
        Copy link
      </Button>
      {typeof navigator.share === "function" && (
        <Button variant="outline" onClick={share}>
          Share
        </Button>
      )}
    </div>
  )
}
