import { z } from "zod"

const bool = z.boolean()
const integer = (min: number, max: number) => z.number().int().min(min).max(max)

// Existing Firestore paths are deliberately retained. Reading never migrates data.
export const SETTINGS = {
  "secret-santa": {
    collection: "secretSantaSettings",
    schema: z.object({
      defaultBudget: z.string().max(50).default(""),
      showMyExchangesOnly: bool.default(false),
    }),
  },
  lmgtfy: {
    collection: "lmgtfySettings",
    schema: z.object({
      defaultAnimationSpeed: z.number().min(0.5).max(2).default(1),
      redirectDelay: integer(0, 10000).default(1500),
      showQueryInAnimation: bool.default(true),
    }),
  },
  "whos-in": {
    collection: "whosInSettings",
    schema: z.object({
      defaultSpots: integer(2, 60).default(10),
      hostPlays: bool.default(true),
    }),
  },
  "next-watch": {
    schema: z.object({
      spinDuration: z.number().min(1).max(8).default(3.2),
      showYear: bool.default(true),
    }),
  },
} satisfies Record<string, { collection?: string; schema: z.ZodObject }>

export type SettingsAppId = keyof typeof SETTINGS
export type AppSettings<K extends SettingsAppId> = z.infer<(typeof SETTINGS)[K]["schema"]>
export type SettingsValues = Record<string, unknown>

export function settingsDefinition(appId: SettingsAppId): {
  collection?: string
  schema: z.ZodObject
} {
  return SETTINGS[appId]
}
export function defaultSettings(appId: SettingsAppId): SettingsValues {
  return settingsDefinition(appId).schema.parse({})
}

// Recover valid fields independently from malformed legacy documents, without writing repairs.
export function readSettings(appId: SettingsAppId, raw: unknown): SettingsValues {
  const values = defaultSettings(appId)
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return values
  for (const [key, validator] of Object.entries(settingsDefinition(appId).schema.shape)) {
    const parsed = (validator as z.ZodType).safeParse((raw as SettingsValues)[key])
    if (parsed.success) values[key] = parsed.data
  }
  return values
}

export function validateSettings(appId: SettingsAppId, raw: unknown): SettingsValues {
  return settingsDefinition(appId).schema.parse(raw)
}

export function parseSettingsImport(appId: SettingsAppId, raw: unknown): SettingsValues {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid settings file")
  const document = raw as SettingsValues
  let settings: unknown = document
  if ("appId" in document || "version" in document || "settings" in document) {
    if (document.appId !== appId || document.version !== 1)
      throw new Error("Choose a settings export for this app")
    settings = document.settings
  }
  if (
    !settings ||
    typeof settings !== "object" ||
    Array.isArray(settings) ||
    !Object.keys(settings).some((key) => Object.hasOwn(settingsDefinition(appId).schema.shape, key))
  )
    throw new Error("No preferences for this app were found")
  return validateSettings(appId, settings)
}

export function settingsStorageKey(appId: SettingsAppId, uid?: string): string {
  return `amerlol:settings:${appId}:${uid ?? "guest"}`
}

export const SETTING_LABELS: Record<string, string> = {
  defaultBudget: "Default gift budget",
  showMyExchangesOnly: "Show only exchanges I created or joined",
  defaultAnimationSpeed: "Animation speed",
  redirectDelay: "Delay before search (milliseconds)",
  showQueryInAnimation: "Show query during animation",
  spinDuration: "Wheel duration (seconds)",
  showYear: "Show movie release years",
  defaultSpots: "Spots in a new game",
  hostPlays: "Put me on the list when I start a game",
}
