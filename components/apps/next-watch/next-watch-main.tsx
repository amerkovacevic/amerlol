"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { Plus, Search, X } from "lucide-react"
import { toast } from "sonner"
import { FlickFeedAd } from "@/components/apps/next-watch/flickfeed-ad"
import { useAppSettings } from "@/components/apps/settings-provider"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { isMovieList, parseLetterboxdCsv, safeMovieUrl, type Movie } from "@/lib/apps/watchlist"
import { useHydrated } from "@/lib/hooks/use-hydrated"
import { readStorage, writeStorage } from "@/lib/storage"

// Slices alternate between the site color's shades, so the wheel matches whatever color is picked.
const SLICES = [
  { fill: "hsl(var(--primary))", text: "hsl(var(--primary-foreground))" },
  { fill: "hsl(var(--tint))", text: "hsl(var(--tint-foreground))" },
  { fill: "hsl(var(--deep))", text: "hsl(var(--deep-foreground))" },
  { fill: "hsl(var(--secondary))", text: "hsl(var(--secondary-foreground))" },
]
/** The last slice sits next to the first, so it never repeats its shade. */
function sliceAt(index: number, count: number) {
  const repeatsFirst = index > 0 && index === count - 1 && index % SLICES.length === 0
  return SLICES[repeatsFirst ? 2 : index % SLICES.length]
}
const STORAGE_KEY = "next-watch-movies-v1"
const NO_MOVIES: Movie[] = []

/** A malformed stored list is reported and never overwritten. */
function readWatchlist(): { movies: Movie[]; writable: boolean } {
  const saved = readStorage(STORAGE_KEY)
  if (saved === null) return { movies: [], writable: true }
  try {
    const movies: unknown = JSON.parse(saved)
    if (isMovieList(movies)) return { movies, writable: true }
  } catch {
    // Fall through to the read-only state below.
  }
  return { movies: [], writable: false }
}

export function NextWatchMain() {
  const settings = useAppSettings("next-watch")
  const reduceMotion = Boolean(useReducedMotion())
  const spinSeconds = reduceMotion ? 0.5 : settings.spinDuration
  const hydrated = useHydrated()
  const [stored] = React.useState(readWatchlist)
  const [savedMovies, setSavedMovies] = React.useState(stored.movies)
  // The server render has no storage, so show the saved list only after hydration.
  const movies = hydrated ? savedMovies : NO_MOVIES
  const fileInput = React.useRef<HTMLInputElement>(null)
  const resultTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [rotation, setRotation] = React.useState(0)
  const [spinning, setSpinning] = React.useState(false)
  const [winner, setWinner] = React.useState<Movie | null>(null)
  const [search, setSearch] = React.useState("")
  const [newMovie, setNewMovie] = React.useState("")
  const [clearing, setClearing] = React.useState(false)
  const [dragging, setDragging] = React.useState(false)

  React.useEffect(() => {
    if (!stored.writable) toast.error("Your stored watchlist could not be read. It has been left untouched.")
  }, [stored.writable])

  React.useEffect(() => () => clearTimeout(resultTimer.current), [])

  const setMovies = (next: Movie[]) => {
    setSavedMovies(next)
    if (stored.writable && !writeStorage(STORAGE_KEY, JSON.stringify(next))) {
      toast.error("Your watchlist could not be saved on this device")
    }
  }

  const segments = React.useMemo(
    () =>
      movies
        .map(
          (_, i) =>
            `${sliceAt(i, movies.length).fill} ${(i / movies.length) * 360}deg ${((i + 1) / movies.length) * 360}deg`
        )
        .join(", "),
    [movies]
  )
  const visible = movies.filter((movie) =>
    `${movie.name} ${movie.year || ""}`.toLowerCase().includes(search.toLowerCase())
  )

  const importFile = async (file?: File) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith(".csv"))
      return toast.error("Choose the CSV file from your Letterboxd export")
    try {
      const imported = parseLetterboxdCsv(await file.text())
      if (!imported.length) return toast.error("We couldn't find any movies in that CSV")
      setMovies(imported)
      setSearch("")
      toast.success(`Imported ${imported.length} movies from Letterboxd`)
    } catch {
      toast.error("That watchlist couldn't be imported")
    }
  }
  const addMovie = () => {
    const name = newMovie.trim()
    if (name) {
      setMovies([...movies, { id: `manual-${Date.now()}`, name }])
      setNewMovie("")
    }
  }
  const spin = () => {
    if (movies.length < 2 || spinning) return
    const index = Math.floor(Math.random() * movies.length),
      angle = 360 / movies.length
    const desired = 360 - (index + 0.5) * angle,
      normalized = ((rotation % 360) + 360) % 360
    setSpinning(true)
    setRotation((value) => value + ((desired - normalized + 360) % 360) + (reduceMotion ? 360 : 1800))
    resultTimer.current = setTimeout(() => {
      setWinner(movies[index])
      setSpinning(false)
    }, spinSeconds * 1000)
  }

  return (
    <div>
      <input
        ref={fileInput}
        aria-label="Import Letterboxd watchlist CSV"
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(event) => {
          importFile(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      <div className="grid items-start gap-x-14 gap-y-12 grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
        {/* The spinning wheel is a rotated square, whose corners would widen the page on phones. */}
        <section aria-label="Wheel" className="overflow-x-clip">
          <div className="flex flex-col items-center">
            {movies.length ? (
              <>
                <div className="relative mb-10 mt-6 grid place-items-center">
                  <div className="absolute -top-4 z-20 h-0 w-0 border-x-18 border-t-34 border-x-transparent border-t-foreground" />
                  <div
                    className="relative aspect-square w-[min(84vw,460px)] rounded-full border-10 border-foreground"
                    style={{
                      background: `conic-gradient(${segments})`,
                      transform: `rotate(${rotation}deg)`,
                      transition: spinning ? `transform ${spinSeconds}s cubic-bezier(.12,.7,.18,1)` : "none",
                    }}
                    aria-label={`Wheel containing ${movies.length} movies`}
                  >
                    {movies.length <= 14 &&
                      movies.map((movie, i) => {
                        const angle = i * (360 / movies.length) + 180 / movies.length
                        const flip = angle > 180
                        return (
                          <span
                            key={movie.id}
                            className="absolute left-1/2 top-1/2 flex h-12 w-[46%] origin-left items-center justify-end pl-14 pr-3 text-center text-xs font-bold leading-tight sm:text-sm sm:leading-5"
                            style={{
                              // Slices start at the top; text runs outward from the center.
                              transform: `translateY(-50%) rotate(${angle - 90}deg)`,
                              color: sliceAt(i, movies.length).text,
                            }}
                          >
                            <span
                              className="line-clamp-2"
                              style={{ transform: flip ? "rotate(180deg)" : undefined }}
                            >
                              {movie.name}
                            </span>
                          </span>
                        )
                      })}
                    <div className="absolute inset-[42%] rounded-full bg-foreground" />
                  </div>
                </div>
                <Button
                  size="lg"
                  className="h-16 rounded-2xl px-10 text-xl"
                  disabled={spinning || movies.length < 2}
                  onClick={spin}
                >
                  {spinning ? "Hold on…" : "Spin it"}
                </Button>
                <p className="mt-4 text-center text-muted-foreground">
                  {movies.length < 2 ? "Add one more movie to spin." : "Whatever it lands on, you watch."}
                </p>
              </>
            ) : (
              <button
                type="button"
                className={`w-full rounded-3xl border-[3px] border-dashed p-8 text-left transition-colors sm:p-12 ${dragging ? "border-foreground bg-tint text-tint-foreground" : "border-input hover:border-foreground"}`}
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  importFile(e.dataTransfer.files[0])
                }}
              >
                <span className="display block text-3xl font-extrabold leading-tight sm:text-4xl sm:leading-10">
                  Drop your watchlist.csv here
                </span>
                <span className="mt-3 block text-lg">
                  or click to go find it. You can also just type movies in.
                </span>
              </button>
            )}
          </div>
          <p className="mt-8 max-w-xl text-muted-foreground">
            To get the file, download your data from{" "}
            <a
              className="link text-foreground"
              href="https://letterboxd.com/settings/data/"
              target="_blank"
              rel="noreferrer"
            >
              Letterboxd settings
            </a>
            , unzip it, and look for <strong className="text-foreground">watchlist.csv</strong>.
            {movies.length > 0 && (
              <>
                {" "}
                <button
                  type="button"
                  className="link text-foreground"
                  onClick={() => fileInput.current?.click()}
                >
                  Import a new one
                </button>
              </>
            )}
          </p>
        </section>
        <div className="space-y-5">
          <section aria-labelledby="watchlist-title" className="rounded-3xl bg-card p-6">
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <h2 id="watchlist-title" className="text-2xl font-extrabold">
                Your watchlist
              </h2>
              <span className="shrink-0 text-muted-foreground">
                {movies.length} {movies.length === 1 ? "movie" : "movies"}
              </span>
            </div>
            <div className="flex max-h-136 flex-col">
              <div className="mb-4 flex gap-2">
                <Input
                  value={newMovie}
                  onChange={(e) => setNewMovie(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addMovie()
                  }}
                  aria-label="Add a movie"
                  placeholder="Add a movie"
                />
                <Button size="icon" onClick={addMovie} aria-label="Add movie" className="shrink-0">
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              {movies.length > 8 && (
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Find a movie"
                    placeholder="Find a movie…"
                    className="pl-9"
                  />
                </div>
              )}
              <div className="min-h-0 flex-1 overflow-y-auto">
                <AnimatePresence initial={false}>
                  {visible.map((movie) => {
                    const index = movies.findIndex((item) => item.id === movie.id)
                    return (
                      <motion.div
                        layout
                        exit={{ opacity: 0, x: 20 }}
                        key={movie.id}
                        className="group flex items-center gap-3 border-b py-2.5 last:border-b-0"
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded-[5px]"
                          style={{ background: sliceAt(index, movies.length).fill }}
                        />
                        <p className="min-w-0 flex-1 truncate">
                          <span className="font-bold">{movie.name}</span>
                          {settings.showYear && movie.year && (
                            <span className="ml-2 text-muted-foreground">{movie.year}</span>
                          )}
                        </p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setMovies(movies.filter((item) => item.id !== movie.id))}
                          aria-label={`Remove ${movie.name}`}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
                {!visible.length && (
                  <p className="py-4 text-muted-foreground">
                    {movies.length
                      ? "Nothing by that name."
                      : "Empty so far. Add a couple of movies to get a wheel."}
                  </p>
                )}
              </div>
              {movies.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-4 self-start px-0 text-muted-foreground hover:bg-transparent hover:text-destructive hover:underline"
                  disabled={spinning}
                  onClick={() => setClearing(true)}
                >
                  Clear the list
                </Button>
              )}
            </div>
          </section>
          <FlickFeedAd />
        </div>
      </div>
      <ConfirmDialog
        open={clearing}
        title="Clear the list?"
        confirmLabel="Clear it"
        cancelLabel="Keep it"
        destructive
        onClose={() => setClearing(false)}
        onConfirm={async () => {
          setMovies([])
          return true
        }}
      >
        Every movie comes off the wheel, and there&apos;s no undo.
      </ConfirmDialog>
      <Dialog
        open={Boolean(winner)}
        onOpenChange={(open) => {
          if (!open) setWinner(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="text-left sm:text-left">
            <DialogDescription className="text-lg">Tonight you're watching</DialogDescription>
            <DialogTitle className="text-4xl font-black">{winner?.name}</DialogTitle>
            {settings.showYear && winner?.year && <p className="text-muted-foreground">{winner.year}</p>}
          </DialogHeader>
          <div className="mt-4 grid gap-2">
            {safeMovieUrl(winner?.uri) && (
              <Button asChild>
                <a href={safeMovieUrl(winner?.uri)} target="_blank" rel="noreferrer">
                  Open on Letterboxd
                </a>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setWinner(null)
                setTimeout(spin, 150)
              }}
            >
              Spin again
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
