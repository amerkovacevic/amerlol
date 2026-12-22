import Link from "next/link"
import { AppArt } from "@/components/tiles/app-art"
import type { AppEntry, TileColor } from "@/lib/apps/registry"
import { cn } from "@/lib/utils"

export const TILE_COLORS: Record<TileColor, string> = {
  primary: "bg-primary text-primary-foreground",
  deep: "bg-deep text-deep-foreground",
  tint: "bg-tint text-tint-foreground",
  plain: "bg-card text-card-foreground",
}

export function AppTile({ app }: { app: AppEntry }) {
  return (
    <Link
      href={`/a/${app.appId}`}
      className={cn(
        "relative block min-h-92 overflow-hidden rounded-xl p-7 outline-hidden focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring sm:p-9",
        TILE_COLORS[app.tile]
      )}
    >
      <h2 className="text-3xl font-extrabold leading-none sm:text-4xl sm:leading-10">{app.name}</h2>
      <p className="mt-3 max-w-84 text-lg leading-snug">{app.description}</p>
      <AppArt appId={app.appId} crop="tile" />
    </Link>
  )
}
