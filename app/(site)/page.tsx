import Link from "next/link"
import { AppTile } from "@/components/tiles/app-tile"
import { ColorPicker } from "@/components/tiles/color-picker"
import { APP_REGISTRY } from "@/lib/apps/registry"

export default function HomePage() {
  return (
    <main id="main" className="wrap pb-20 pt-10 sm:pt-16">
      <h1 className="text-[2.6rem] font-black leading-[1.02] sm:text-6xl lg:text-7xl">
        Hi, I&apos;m Amer.
        <br />I make things and <br className="hidden sm:block" />
        put them here.
      </h1>
      <p className="mt-6 max-w-[38rem] text-xl leading-relaxed text-muted-foreground">
        Mostly small stuff I wanted for myself or my friends. It&apos;s all free, so help yourself.{" "}
        <Link href="/about" className="link text-foreground">
          More about me
        </Link>
      </p>

      {/* The logo, but it's the home page. */}
      <div className="tiles mt-12 sm:mt-16 md:grid-cols-2">
        {APP_REGISTRY.map((app) => (
          <AppTile key={app.appId} app={app} />
        ))}
        <section className="flex min-h-[23rem] flex-col rounded-xl bg-card p-7 sm:p-9">
          <h2 className="text-3xl font-extrabold leading-none sm:text-4xl">Pick a color</h2>
          <p className="mt-3 max-w-[21rem] text-lg leading-snug">
            It paints the whole site, and it&apos;ll still be there when you come back.
          </p>
          <ColorPicker className="mt-auto" />
        </section>
      </div>
    </main>
  )
}
