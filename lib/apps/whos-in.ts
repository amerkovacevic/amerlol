import { shuffle } from "../random.ts"

export const LIMITS = { title: 60, place: 80, note: 300, name: 30, minSpots: 2, maxSpots: 60 } as const
export const TEAM_NAMES = ["Lights", "Darks", "Colors", "Leftovers"] as const
/** 0 means the game has no teams. */
export const TEAM_COUNTS = [0, 2, 3, 4] as const
const OVER_AFTER_MS = 3 * 60 * 60 * 1000

export interface GameDetails {
  title: string
  place: string
  note: string
  startsAt: Date
  spots: number
  teamCount: number
}

export interface Game extends GameDetails {
  id: string
  hostId: string
  hostName: string
  cancelled: boolean
  /** Player id to team index, from the last draw. */
  teams: Record<string, number>
}

export interface Player {
  id: string
  name: string
  going: boolean
  joinedAt: number
}

/**
 * Nobody is stored as "in" or "waiting". The first people to say yes get the spots, so when someone
 * drops out the next person in line moves up by themselves.
 */
export function splitRoster(players: readonly Player[], spots: number) {
  const going = players
    .filter((player) => player.going)
    .sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1))
  return {
    playing: going.slice(0, spots),
    waiting: going.slice(spots),
    out: players.filter((player) => !player.going).sort((a, b) => a.name.localeCompare(b.name)),
  }
}

/** Random teams whose sizes never differ by more than one. */
export function drawTeams(
  playerIds: readonly string[],
  teamCount: number,
  random: () => number = Math.random
): Record<string, number> {
  if (teamCount < 2 || playerIds.length < teamCount) throw new Error("Not enough players for the teams")
  return Object.fromEntries(shuffle(playerIds, random).map((id, index) => [id, index % teamCount]))
}

/** Groups the people playing by team. Anyone who got a spot after the draw is `unassigned`. */
export function groupTeams(playing: readonly Player[], teams: Record<string, number>, teamCount: number) {
  const hasTeam = (player: Player) => Object.hasOwn(teams, player.id) && teams[player.id] < teamCount
  return {
    teams: Array.from({ length: teamCount }, (_, index) =>
      playing.filter((player) => hasTeam(player) && teams[player.id] === index)
    ),
    unassigned: playing.filter((player) => !hasTeam(player)),
  }
}

export function isOver(game: Pick<Game, "startsAt">, now: number) {
  return now > game.startsAt.getTime() + OVER_AFTER_MS
}

export function cleanName(name: string) {
  return name.trim().replace(/\s+/g, " ").slice(0, LIMITS.name)
}

/** Two people with one name would be impossible to tell apart on the list. */
export function nameTaken(name: string, players: readonly Player[], exceptId?: string) {
  const wanted = cleanName(name).toLowerCase()
  return players.some((player) => player.id !== exceptId && player.name.toLowerCase() === wanted)
}

export function ordinal(value: number) {
  const suffix = { one: "st", two: "nd", few: "rd" } as Record<string, string>
  return `${value}${suffix[new Intl.PluralRules("en", { type: "ordinal" }).select(value)] ?? "th"}`
}

export function formatStart(date: Date) {
  const day = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
  return `${day} at ${time.replace(":00", "")}`
}

/** The value a datetime-local input expects, in the viewer's time zone. */
export function toInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
