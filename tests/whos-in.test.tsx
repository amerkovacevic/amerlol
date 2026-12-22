import * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { GameView } from "../components/apps/whos-in/game-view"
import {
  cleanName,
  drawTeams,
  groupTeams,
  isOver,
  nameTaken,
  ordinal,
  splitRoster,
  type Game,
  type Player,
} from "../lib/apps/whos-in"

const mocks = vi.hoisted(() => ({
  user: null as null | { uid: string },
  show: null as null | ((game: unknown, players: unknown) => void),
  answer: vi.fn(async () => {}),
  updateGame: vi.fn(async () => {}),
  addPlayer: vi.fn(async () => {}),
  removePlayer: vi.fn(async () => {}),
  toastError: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }))
vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ user: mocks.user, account: mocks.user, loading: false }),
}))
vi.mock("@/components/auth/profile-provider", () => ({ useProfile: () => ({ username: null }) }))
vi.mock("@/lib/whos-in/games", () => ({
  watchGame: (_id: string, onGame: (game: unknown) => void, onPlayers: (players: unknown) => void) => {
    mocks.show = (game, players) => {
      onGame(game)
      onPlayers(players)
    }
    return () => {}
  },
  answer: mocks.answer,
  updateGame: mocks.updateGame,
  addPlayer: mocks.addPlayer,
  removePlayer: mocks.removePlayer,
  deleteGame: vi.fn(),
}))

const player = (id: string, joinedAt: number, going = true): Player => ({
  id,
  name: `Name ${id}`,
  going,
  joinedAt,
})
const game: Game = {
  id: "g1",
  title: "Thursday soccer",
  place: "The usual field",
  note: "",
  startsAt: new Date(Date.now() + 86_400_000),
  spots: 2,
  teamCount: 2,
  teams: {},
  cancelled: false,
  hostId: "host",
  hostName: "Amer",
}

describe("roster", () => {
  it("gives spots in the order people said yes, and moves the next one up when someone bails", () => {
    const players = [player("c", 3), player("a", 1), player("b", 2), player("d", 0, false)]
    const before = splitRoster(players, 2)
    expect(before.playing.map((entry) => entry.id)).toEqual(["a", "b"])
    expect(before.waiting.map((entry) => entry.id)).toEqual(["c"])
    expect(before.out.map((entry) => entry.id)).toEqual(["d"])
    const after = splitRoster(
      players.map((entry) => (entry.id === "a" ? { ...entry, going: false } : entry)),
      2
    )
    expect(after.playing.map((entry) => entry.id)).toEqual(["b", "c"])
  })

  it("draws even teams with everyone on exactly one", () => {
    const ids = Array.from({ length: 11 }, (_, index) => `p${index}`)
    for (const count of [2, 3, 4]) {
      const teams = drawTeams(ids, count)
      expect(Object.keys(teams).sort()).toEqual([...ids].sort())
      const sizes = Array.from(
        { length: count },
        (_, team) => Object.values(teams).filter((t) => t === team).length
      )
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1)
    }
    expect(() => drawTeams(["a"], 2)).toThrow()
  })

  it("keeps people who arrived after the draw visible", () => {
    const { teams, unassigned } = groupTeams(
      [player("a", 1), player("b", 2), player("late", 3)],
      { a: 0, b: 1, gone: 0 },
      2
    )
    expect(teams.map((team) => team.map((entry) => entry.id))).toEqual([["a"], ["b"]])
    expect(unassigned.map((entry) => entry.id)).toEqual(["late"])
  })

  it("handles names, places in line and finished games", () => {
    expect(cleanName("  Big   Mike ")).toBe("Big Mike")
    expect(nameTaken("name A", [player("a", 1)])).toBe(true)
    expect(nameTaken("name A", [player("a", 1)], "a")).toBe(false)
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal).join(" ")).toBe(
      "1st 2nd 3rd 4th 11th 12th 13th 21st 22nd"
    )
    const start = new Date(0)
    expect(isOver({ startsAt: start }, 60 * 60 * 1000)).toBe(false)
    expect(isOver({ startsAt: start }, 4 * 60 * 60 * 1000)).toBe(true)
  })
})

describe("game page", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    mocks.user = null
  })
  afterEach(cleanup)
  const open = (state: Partial<Game> = {}, players: Player[] = []) => {
    render(<GameView gameId="g1" />)
    act(() => mocks.show!({ ...game, ...state }, players))
  }

  it("lets a guest join with only a name, and refuses one that's already on the list", async () => {
    open({}, [player("a", 1)])
    await userEvent.click(screen.getByRole("button", { name: "I'm in" }))
    expect(mocks.toastError).toHaveBeenLastCalledWith("Put your name down first")
    await userEvent.type(screen.getByLabelText("Your name"), "name a")
    await userEvent.click(screen.getByRole("button", { name: "I'm in" }))
    expect(mocks.answer).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText("Your name"), "smir")
    await userEvent.click(screen.getByRole("button", { name: "I'm in" }))
    await waitFor(() => expect(mocks.answer).toHaveBeenCalledWith("g1", "name asmir", true))
    expect(screen.queryByRole("heading", { name: "You're running this" })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull()
  })

  it("tells people where they are in line and warns before they give up a spot", async () => {
    mocks.user = { uid: "c" }
    const players = [player("a", 1), player("b", 2), player("c", 3)]
    open({}, players)
    expect(screen.getByRole("heading", { name: "You're 1st in line." })).toBeTruthy()
    act(() => mocks.show!(game, players.slice(1)))
    expect(screen.getByRole("heading", { name: "You're in." })).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "I can't make it anymore" }))
    expect(mocks.answer).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Yeah, I'm out" }))
    await waitFor(() => expect(mocks.answer).toHaveBeenCalledWith("g1", "Name c", false))
  })

  it("lets the host draw teams from only the people with a spot", async () => {
    mocks.user = { uid: "host" }
    open({}, [player("a", 1), player("b", 2), player("c", 3)])
    await userEvent.click(screen.getByRole("button", { name: "Draw teams" }))
    const [[, changes]] = mocks.updateGame.mock.calls as unknown as [[string, { teams: object }]]
    expect(Object.keys(changes.teams).sort()).toEqual(["a", "b"])
    act(() => mocks.show!({ ...game, teams: { a: 0, gone: 1 } }, [player("a", 1), player("b", 2)]))
    expect(screen.getByRole("heading", { name: "No team yet" })).toBeTruthy()
    expect(screen.getByText("The list changed since you drew teams.")).toBeTruthy()
  })

  it("closes answers once a game is off or gone", () => {
    open({ cancelled: true })
    expect(screen.getByRole("heading", { name: "It's off." })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "I'm in" })).toBeNull()
    act(() => mocks.show!(null, []))
    expect(screen.getByRole("heading", { name: "This game is gone." })).toBeTruthy()
  })
})
