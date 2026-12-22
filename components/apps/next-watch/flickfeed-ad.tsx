import Image from "next/image"
import { Button } from "@/components/ui/button"

/** The site's one ad. It sits under the watchlist, where people are already thinking about movies. */
export function FlickFeedAd() {
  return (
    <aside aria-label="Ad for FlickFeed" className="rounded-3xl bg-deep p-6 text-deep-foreground">
      <p>A word from our sponsor (also me)</p>
      <div className="mt-4 flex items-center gap-3">
        <Image src="/flickfeed-icon.png" alt="" width={48} height={48} className="h-12 w-12 rounded-xl" />
        <h2 className="text-2xl font-extrabold">FlickFeed</h2>
      </div>
      <p className="mt-3 text-lg leading-snug">
        The wheel picks the movie. The strong opinions are on you. Log them in my film diary app for iPhone,
        and see what your friends got wrong.
      </p>
      <Button asChild className="mt-5">
        <a href="https://flickfeed.app" target="_blank" rel="noopener">
          Fine, show me
        </a>
      </Button>
    </aside>
  )
}
