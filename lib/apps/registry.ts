import type { SettingsAppId } from "./settings"

export type AppId = SettingsAppId

export type AppCategory = "Utilities" | "Games" | "Experiments" | "Social" | "Visual"
export type AppStatus = "live" | "beta" | "comingSoon"

export interface AppEntry {
  appId: AppId
  name: string
  description: string
  category: AppCategory
  tags: string[]
  status: AppStatus
  accent: string
  featured?: boolean
}

export const APP_REGISTRY: AppEntry[] = [
  {
    appId: "next-watch",
    name: "Next Watch",
    description: "Import your Letterboxd watchlist and let the wheel pick movie night",
    category: "Games",
    tags: ["movies", "letterboxd", "watchlist", "picker", "random", "wheel"],
    status: "live",
    accent: "from-orange-500 via-emerald-500 to-sky-500",
    featured: true,
  },
  {
    appId: "secret-santa",
    name: "Secret Santa",
    description: "Organize and manage Secret Santa gift exchanges",
    category: "Social",
    tags: ["gifts", "santa", "exchange", "holiday", "social"],
    status: "live",
    accent: "from-red-500 to-pink-500",
    featured: true,
  },
  {
    appId: "lmgtfy",
    name: "Let Me Google That",
    description: "Generate shareable links that play an animation before redirecting to Google search",
    category: "Utilities",
    tags: ["google", "search", "share", "funny", "lmgtfy", "link", "redirect"],
    status: "live",
    accent: "from-blue-500 to-cyan-500",
    featured: true,
  },
]

export function getAppById(appId: string): AppEntry | undefined {
  return APP_REGISTRY.find((app) => app.appId === appId)
}

/** Categories that have at least one app, in registry order. */
export const APP_CATEGORIES: AppCategory[] = [...new Set(APP_REGISTRY.map((app) => app.category))]

export function getFeaturedApps(): AppEntry[] {
  return APP_REGISTRY.filter((app) => app.featured)
}

export function searchApps(query: string): AppEntry[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return APP_REGISTRY
  return APP_REGISTRY.filter((app) =>
    [app.name, app.description, ...app.tags].some((text) => text.toLowerCase().includes(needle))
  )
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
