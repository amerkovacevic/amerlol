import type { Metadata } from "next"
import { buildLog, formatBuildDate } from "@/lib/build-log"

export const metadata: Metadata = {
  title: "About",
  description: "Who Amer is, and what's changed on amer.lol.",
}

export default function AboutPage() {
  return (
    <main id="main" className="wrap pb-16 pt-10 sm:pt-16">
      <h1 className="max-w-[16ch] text-[2.6rem] font-black leading-[1.02] sm:text-6xl sm:leading-none">
        Platform engineer by day, tinkerer after that.
      </h1>
      <div className="mt-8 max-w-152 space-y-4 text-xl leading-relaxed">
        <p>
          I&apos;m Amer. I&apos;m a big fan of the web, and I like building things that are useful, fun, or
          ideally both.
        </p>
        <p>
          This is where they end up. I add to it slowly, usually because I needed something in my own life and
          figured someone else might too.
        </p>
      </div>

      <h2 className="mt-20 text-3xl font-extrabold">What I&apos;ve been up to</h2>
      <ol className="mt-8 space-y-10">
        {buildLog.map((entry) => (
          <li key={`${entry.date}-${entry.title}`} className="grid gap-x-10 gap-y-1 md:grid-cols-[9rem_1fr]">
            <time dateTime={entry.date} className="pt-0.5 text-muted-foreground">
              {formatBuildDate(entry.date)}
            </time>
            <div className="max-w-152">
              <h3 className="text-xl font-extrabold">{entry.title}</h3>
              <p className="mt-1.5 text-lg leading-relaxed">{entry.description}</p>
            </div>
          </li>
        ))}
      </ol>
    </main>
  )
}
