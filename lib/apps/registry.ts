import type { SettingsAppId } from "./settings"

export type AppId = SettingsAppId

/** Which shade of the chosen site color fills the app's tile. */
export type TileColor = "primary" | "deep" | "tint" | "plain"

export interface AppEntry {
  appId: AppId
  name: string
  description: string
  tile: TileColor
}

/** Every app, in the order the home page shows them. */
export const APP_REGISTRY: AppEntry[] = [
  {
    appId: "next-watch",
    name: "Next Watch",
    description: "Can't agree on a movie? Load your Letterboxd watchlist and let the wheel decide.",
    tile: "primary",
  },
  {
    appId: "secret-santa",
    name: "Secret Santa",
    description: "Set up a gift exchange, let people join, and draw names. Everyone only sees their own.",
    tile: "deep",
  },
  {
    appId: "lmgtfy",
    name: "Let Me Google That",
    description: "For when someone asks you a question they could have googled.",
    tile: "tint",
  },
  {
    appId: "whos-in",
    name: "Who's In",
    description: "Getting ten people to one soccer game, without the 200 messages.",
    tile: "plain",
  },
]

export function getAppById(appId: string): AppEntry | undefined {
  return APP_REGISTRY.find((app) => app.appId === appId)
}

export function validateAppRegistry(): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const seen = new Set<string>()
  APP_REGISTRY.forEach((app, index) => {
    if (seen.has(app.appId)) errors.push(`Duplicate appId "${app.appId}" found at index ${index}`)
    seen.add(app.appId)
    if (!app.name.trim()) errors.push(`App "${app.appId}" has empty name`)
  })
  return { valid: errors.length === 0, errors }
}
