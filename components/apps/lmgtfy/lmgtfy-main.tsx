"use client"

import * as React from "react"
import { useAppSettings, useSettingsContext } from "@/components/apps/settings-provider"
import { copyText } from "@/lib/browser"
import { useHydrated } from "@/lib/hooks/use-hydrated"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { Search } from "lucide-react"
import { toast } from "sonner"

// What a shared link says before giving in and googling it. Delays are in milliseconds.
const ANIMATION_STEPS = [
  { text: "Hmm...", delay: 1200 },
  { text: "Let me think...", delay: 1500 },
  { text: "Oh wait!", delay: 1000 },
  { text: "I know!", delay: 800 },
  { text: "Let me...", delay: 1200 },
  { text: "Let me just...", delay: 1400 },
  { text: "Let me google that for you.", delay: 2000 },
]
const TOTAL_DELAY = ANIMATION_STEPS.reduce((total, step) => total + step.delay, 0)

const EXAMPLE_QUERIES = [
  "How to make pizza?",
  "What is React?",
  "Why is the sky blue?",
  "Best restaurants near me",
  "How to tie a tie?",
  "What time is it?",
]

const COPIED_RESET_MS = 2000

/** Playback options carried by a shared link; missing or invalid values fall back to settings. */
interface SharedLink {
  query: string
  speed: number | null
  delay: number | null
  showQuery: boolean | null
}

function readSharedLink(): SharedLink | null {
  if (typeof window === "undefined") return null
  const params = new URLSearchParams(window.location.search)
  const query = params.get("q")?.trim()
  if (!query) return null
  const speed = Number(params.get("speed"))
  const delay = Number(params.get("delay"))
  return {
    query,
    speed: speed >= 0.5 && speed <= 2 ? speed : null,
    delay: params.has("delay") && Number.isInteger(delay) && delay >= 0 && delay <= 10_000 ? delay : null,
    showQuery: params.has("show") ? params.get("show") !== "0" : null,
  }
}

export function LMGTFYMain() {
  const settings = useAppSettings("lmgtfy")
  const { loading: settingsLoading } = useSettingsContext()
  const hydrated = useHydrated()
  // The link is only readable in the browser, so the animation starts after hydration.
  const [sharedLink] = React.useState(readSharedLink)
  const playing = hydrated ? sharedLink : null
  const [query, setQuery] = React.useState("")
  const [shareableLink, setShareableLink] = React.useState("")
  const [copied, setCopied] = React.useState(false)
  const [currentStep, setCurrentStep] = React.useState(0)
  const [typed, setTyped] = React.useState(0)
  const [showRedirect, setShowRedirect] = React.useState(false)
  const copiedTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const canShare = hydrated && typeof navigator.share === "function"
  const speed = sharedLink?.speed ?? settings.defaultAnimationSpeed
  const redirectDelay = sharedLink?.delay ?? settings.redirectDelay
  const showQuery = sharedLink?.showQuery ?? settings.showQueryInAnimation

  React.useEffect(() => () => clearTimeout(copiedTimer.current), [])

  // Play the shared link's animation once settings (the playback fallbacks) are known.
  React.useEffect(() => {
    if (!sharedLink || settingsLoading) return
    const timers: ReturnType<typeof setTimeout>[] = []
    let elapsed = 0
    ANIMATION_STEPS.forEach((step, index) => {
      if (index > 0) timers.push(setTimeout(() => setCurrentStep(index), elapsed))
      elapsed += step.delay / speed
    })
    // The question types itself out over the second half.
    const letters = Array.from(sharedLink.query).length
    for (let count = 1; count <= letters; count++)
      timers.push(setTimeout(() => setTyped(count), (TOTAL_DELAY / speed) * (0.45 + (0.5 * count) / letters)))
    timers.push(setTimeout(() => setShowRedirect(true), elapsed))
    timers.push(
      setTimeout(() => {
        window.location.href = `https://www.google.com/search?q=${encodeURIComponent(sharedLink.query)}`
      }, elapsed + redirectDelay)
    )
    return () => timers.forEach(clearTimeout)
  }, [sharedLink, settingsLoading, speed, redirectDelay])

  const generateLink = (text = query) => {
    const trimmed = text.trim()
    if (!trimmed) {
      toast.error("Type a question first")
      return
    }
    const params = new URLSearchParams({
      q: trimmed,
      speed: String(settings.defaultAnimationSpeed),
      delay: String(settings.redirectDelay),
      show: settings.showQueryInAnimation ? "1" : "0",
    })
    setShareableLink(`${window.location.origin}${window.location.pathname}?${params}`)
    toast.success("Link's ready")
  }

  const copyLink = async () => {
    if (!(await copyText(shareableLink, "Link copied"))) return
    setCopied(true)
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_RESET_MS)
  }

  const shareLink = async () => {
    if (!canShare) return copyLink()
    try {
      await navigator.share({ title: "Let me Google that for you!", text: query, url: shareableLink })
      toast.success("Link shared")
    } catch (error) {
      // Closing the share sheet is not an error.
      if ((error as Error).name !== "AbortError") toast.error("That didn't share. Copy the link instead.")
    }
  }

  if (playing) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-primary p-5 text-primary-foreground">
        <div className="w-full max-w-3xl">
          <p
            role="status"
            className="display min-h-[2.2em] text-5xl font-black leading-[1.05] sm:text-7xl sm:leading-none"
          >
            {showRedirect ? "There you go." : ANIMATION_STEPS[currentStep].text}
          </p>
          <div className="mt-10 flex min-h-16 items-center gap-4 rounded-2xl bg-card px-5 py-4 text-xl text-card-foreground sm:text-2xl">
            <Search className="h-6 w-6 shrink-0" strokeWidth={3} aria-hidden="true" />
            <p className="min-w-0 wrap-break-word">
              {showQuery && (
                <>
                  <span className="sr-only">{playing.query}</span>
                  <span aria-hidden="true">{Array.from(playing.query).slice(0, typed).join("")}</span>
                </>
              )}
              <span
                aria-hidden="true"
                className="art-caret ml-0.5 inline-block h-[1.1em] w-[3px] translate-y-[0.2em] bg-primary"
              />
            </p>
          </div>
          <p className={cn("mt-6 text-xl", !showRedirect && "invisible")}>Off to Google...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          generateLink()
        }}
      >
        <Label htmlFor="query" className="text-xl font-bold">
          What did they ask you?
        </Label>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <Input
            id="query"
            placeholder="how to tie a tie"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            className="h-14 flex-1 rounded-xl px-4 text-lg"
          />
          <Button type="submit" size="lg" className="h-14 rounded-xl" disabled={!query.trim()}>
            Make the link
          </Button>
        </div>
      </form>

      <p className="mt-5 leading-loose text-muted-foreground">
        Or start with a classic:{" "}
        {EXAMPLE_QUERIES.map((example, index) => (
          <React.Fragment key={example}>
            {index > 0 && ", "}
            <button
              type="button"
              className="link text-foreground"
              onClick={() => {
                setQuery(example)
                generateLink(example)
              }}
            >
              {example}
            </button>
          </React.Fragment>
        ))}
      </p>

      {shareableLink && (
        <section aria-labelledby="link-title" className="mt-10 rounded-3xl bg-card p-6 sm:p-8">
          <h2 id="link-title" className="text-2xl font-extrabold">
            Send them this
          </h2>
          <code className="mt-3 block break-all text-base">{shareableLink}</code>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={copyLink}>{copied ? "Copied" : "Copy link"}</Button>
            {canShare && (
              <Button onClick={shareLink} variant="outline">
                Share
              </Button>
            )}
            <Button onClick={() => window.open(shareableLink, "_blank", "noopener")} variant="outline">
              See what they&apos;ll see
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
