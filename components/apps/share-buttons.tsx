"use client"

import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { copyText } from "@/lib/browser"

interface ShareButtonsProps {
  /** Site path of the invite, such as `/a/whos-in/?g=…`. */
  path: string
  /** Goes with the link in the share sheet. */
  text: string
  /** Keeps the buttons from competing with a more important one nearby. */
  quiet?: boolean
}

export function ShareButtons({ path, text, quiet = false }: ShareButtonsProps) {
  const link = () => window.location.origin + path
  const share = async () => {
    try {
      await navigator.share({ text, url: link() })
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
