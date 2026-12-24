import * as React from "react"
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  SETTINGS,
  defaultSettings,
  readSettings,
  settingsStorageKey,
  validateSettings,
  parseSettingsImport,
  type SettingsAppId,
} from "../lib/apps/settings"
import { AppSettingsProvider, useSettingsContext } from "../components/apps/settings-provider"
import { AppSettingsPanel } from "../components/apps/app-settings-panel"
import { APP_REGISTRY, validateAppRegistry } from "../lib/apps/registry"
import { parseLetterboxdCsv, safeMovieUrl, isMovieList } from "../lib/apps/watchlist"

const state = vi.hoisted(() => ({
  user: null as null | { uid: string },
  documents: new Map<string, Record<string, unknown>>(),
  writes: vi.fn(),
  failRead: false,
  failWrite: false,
  listeners: new Map<string, (snapshot: unknown) => void>(),
}))
vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ user: state.user, account: state.user, loading: false }),
}))
vi.mock("@/lib/firebase/db", () => ({ db: {} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  serverTimestamp: () => "server-time",
  onSnapshot: (path: string, next: (snapshot: unknown) => void, fail: () => void) => {
    if (state.failRead) {
      fail()
      return () => {}
    }
    state.listeners.set(path, next)
    next({
      exists: () => state.documents.has(path),
      data: () => state.documents.get(path),
    })
    return () => {
      state.listeners.delete(path)
    }
  },
  runTransaction: async (_db: unknown, callback: (transaction: unknown) => Promise<void>) => {
    if (state.failWrite) throw new Error("Network unavailable")
    return await callback({
      get: async (path: string) => ({
        exists: () => state.documents.has(path),
        data: () => state.documents.get(path),
      }),
      set: (path: string, values: Record<string, unknown>, options: { merge: boolean }) => {
        state.writes(path, values, options)
        state.documents.set(path, {
          ...(options.merge ? state.documents.get(path) : {}),
          ...values,
        })
        queueMicrotask(() =>
          state.listeners.get(path)?.({
            exists: () => true,
            data: () => state.documents.get(path),
          })
        )
      },
    })
  },
}))

function Probe() {
  const context = useSettingsContext()
  return <output data-testid="values">{JSON.stringify(context.values)}</output>
}
const panel = (appId: SettingsAppId) => (
  <AppSettingsProvider appId={appId}>
    <AppSettingsPanel />
    <Probe />
  </AppSettingsProvider>
)
const values = () => JSON.parse(screen.getByTestId("values").textContent!)
beforeEach(() => {
  localStorage.clear()
  state.documents.clear()
  state.listeners.clear()
  state.writes.mockClear()
  state.user = null
  state.failRead = false
  state.failWrite = false
})
afterEach(cleanup)

describe("all app settings", () => {
  it("accepts current and legacy exports while rejecting another app's export", () => {
    expect(
      parseSettingsImport("lmgtfy", {
        appId: "lmgtfy",
        version: 1,
        settings: { redirectDelay: 18 },
      }).redirectDelay
    ).toBe(18)
    expect(parseSettingsImport("lmgtfy", { redirectDelay: 20 }).redirectDelay).toBe(20)
    expect(() =>
      parseSettingsImport("lmgtfy", {
        appId: "secret-santa",
        version: 1,
        settings: { redirectDelay: 18 },
      })
    ).toThrow()
    expect(() => parseSettingsImport("lmgtfy", { unrelated: true })).toThrow()
  })
  it("covers every registered app", () => {
    expect(validateAppRegistry()).toEqual({ valid: true, errors: [] })
    expect(APP_REGISTRY.map((app) => app.appId).sort()).toEqual(Object.keys(SETTINGS).sort())
  })
  for (const appId of Object.keys(SETTINGS) as SettingsAppId[]) {
    it(`${appId}: loads without writes, saves validated preferences, cancels drafts and resets without touching data`, async () => {
      const originalData = JSON.stringify({
        movies: ["keep"],
        results: [500],
        exchanges: ["keep"],
      })
      localStorage.setItem("existing-user-data", originalData)
      const setItem = vi.spyOn(Storage.prototype, "setItem")
      render(panel(appId))
      await screen.findByRole("button", { name: "Reset preferences" })
      expect(setItem).not.toHaveBeenCalled()
      expect(state.writes).not.toHaveBeenCalled()
      expect(values()).toEqual(defaultSettings(appId))
      const user = userEvent.setup()
      // Not every app has a checkbox, so fall back to typing in its first text field.
      const control = () =>
        (screen.queryAllByRole("checkbox")[0] ?? screen.getAllByRole("textbox")[0]) as HTMLInputElement
      const shown = () => (control().type === "checkbox" ? control().checked : control().value)
      const change = () =>
        control().type === "checkbox" ? user.click(control()) : user.type(control(), "$20")
      const initial = shown()
      await change()
      expect(values()).toEqual(defaultSettings(appId))
      await user.click(screen.getByRole("button", { name: "Cancel changes" }))
      expect(shown()).toBe(initial)
      await change()
      await user.click(screen.getByRole("button", { name: "Save settings" }))
      await waitFor(() => expect(localStorage.getItem(settingsStorageKey(appId))).not.toBeNull())
      expect(values()).not.toEqual(defaultSettings(appId))
      await user.click(screen.getByRole("button", { name: "Reset preferences" }))
      expect(values()).not.toEqual(defaultSettings(appId))
      await user.click(screen.getByRole("button", { name: "Save settings" }))
      await waitFor(() => expect(values()).toEqual(defaultSettings(appId)))
      expect(localStorage.getItem("existing-user-data")).toBe(originalData)
      expect(state.writes).not.toHaveBeenCalled()
    })
  }
  it("recovers malformed fields independently without mutating the source", () => {
    const raw = {
      redirectDelay: -1,
      showQueryInAnimation: false,
      defaultAnimationSpeed: "fast",
      retainedMetadata: { keep: true },
    }
    const before = JSON.stringify(raw)
    expect(readSettings("lmgtfy", raw)).toEqual({
      defaultAnimationSpeed: 1,
      redirectDelay: 1500,
      showQueryInAnimation: false,
    })
    expect(JSON.stringify(raw)).toBe(before)
    expect(() => validateSettings("lmgtfy", { defaultAnimationSpeed: "2" })).toThrow()
    expect(() => validateSettings("secret-santa", { defaultBudget: "x".repeat(51) })).toThrow()
  })
  it("does not claim a save succeeded when local storage is blocked", async () => {
    render(panel("next-watch"))
    await screen.findByRole("checkbox")
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage is full")
    })
    await userEvent.click(screen.getByRole("checkbox"))
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Storage is full")
    expect(values().showYear).toBe(true)
  })
  it("blocks saves after corrupt local data is detected and leaves that data intact", async () => {
    const key = settingsStorageKey("next-watch")
    localStorage.setItem(key, "{broken")
    render(panel("next-watch"))
    await screen.findByRole("alert")
    expect(
      (
        screen.getByRole("button", {
          name: "Save settings",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
    expect(localStorage.getItem(key)).toBe("{broken")
  })
  it("rejects invalid imports without changing the stored settings", async () => {
    render(panel("lmgtfy"))
    const input = await screen.findByLabelText("Import settings")
    const file = new File(['{"redirectDelay": -500}'], "bad.json", {
      type: "application/json",
    })
    Object.defineProperty(file, "text", {
      value: async () => '{"redirectDelay": -500}',
    })
    fireEvent.change(input, { target: { files: [file] } })
    await screen.findByRole("alert")
    expect(localStorage.getItem(settingsStorageKey("lmgtfy"))).toBeNull()
  })
})

describe("account settings persistence", () => {
  it("merges local edits without overwriting unrelated preferences changed in another tab", async () => {
    const key = settingsStorageKey("lmgtfy")
    localStorage.setItem(
      key,
      JSON.stringify({ redirectDelay: 1500, showQueryInAnimation: false, futureField: "keep" })
    )
    render(panel("lmgtfy"))
    fireEvent.change(await screen.findByLabelText("Delay before search (milliseconds)"), {
      target: { value: "18" },
    })
    localStorage.setItem(
      key,
      JSON.stringify({ redirectDelay: 1500, showQueryInAnimation: true, futureField: "keep" })
    )
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    await waitFor(() => expect(values().redirectDelay).toBe(18))
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
      redirectDelay: 18,
      showQueryInAnimation: true,
      futureField: "keep",
    })
  })
  const path = "users/alice/lmgtfySettings/default"
  it("merges only edited preferences and preserves unrelated legacy fields and timestamps", async () => {
    state.user = { uid: "alice" }
    state.documents.set(path, {
      redirectDelay: 18,
      futureField: "keep",
      createdAt: "original",
    })
    render(panel("lmgtfy"))
    await waitFor(() => expect(values().redirectDelay).toBe(18))
    await userEvent.click(screen.getByRole("checkbox", { name: "Show query during animation" }))
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    await waitFor(() => expect(state.writes).toHaveBeenCalledTimes(1))
    expect(state.documents.get(path)).toEqual({
      redirectDelay: 18,
      showQueryInAnimation: false,
      futureField: "keep",
      createdAt: "original",
      updatedAt: "server-time",
    })
  })
  it("rejects conflicting edits from another device", async () => {
    state.user = { uid: "alice" }
    state.documents.set(path, { redirectDelay: 1500 })
    render(panel("lmgtfy"))
    const input = await screen.findByLabelText("Delay before search (milliseconds)")
    fireEvent.change(input, { target: { value: "18" } })
    state.documents.set(path, { redirectDelay: 20 })
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    expect((await screen.findByRole("alert")).textContent).toContain("changed on another device")
    expect(state.writes).not.toHaveBeenCalled()
  })
  it("clears the previous account's draft on account change", async () => {
    state.user = { uid: "alice" }
    state.documents.set(path, { redirectDelay: 20 })
    const view = render(panel("lmgtfy"))
    await waitFor(() => expect(values().redirectDelay).toBe(20))
    fireEvent.change(screen.getByLabelText("Delay before search (milliseconds)"), {
      target: { value: "22" },
    })
    state.user = { uid: "bob" }
    view.rerender(panel("lmgtfy"))
    await waitFor(() => expect(values().redirectDelay).toBe(1500))
    expect((screen.getByLabelText("Delay before search (milliseconds)") as HTMLInputElement).value).toBe(
      "1500"
    )
    expect(state.writes).not.toHaveBeenCalled()
    expect(state.documents.get(path)).toEqual({ redirectDelay: 20 })
  })
  it("blocks save when the remote read fails and can retry", async () => {
    state.user = { uid: "alice" }
    state.failRead = true
    render(panel("lmgtfy"))
    await screen.findByRole("alert")
    expect(state.writes).not.toHaveBeenCalled()
    state.failRead = false
    await userEvent.click(screen.getByRole("button", { name: "Retry loading settings" }))
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
  })
  it("reports remote write failures and keeps the editable draft", async () => {
    state.user = { uid: "alice" }
    state.failWrite = true
    render(panel("lmgtfy"))
    await userEvent.click(await screen.findByRole("checkbox", { name: "Show query during animation" }))
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Network unavailable")
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Show query during animation",
        }) as HTMLInputElement
      ).checked
    ).toBe(false)
  })
})

describe("settings behavior and safeguards", () => {
  it("imports quoted and multiline watchlist rows safely, handles missing fields and rejects unsafe links", () => {
    const movies = parseLetterboxdCsv(
      'Name,Year,Letterboxd URI\r\n"Movie, One",1999,https://letterboxd.com/film/movie-one/\r\n"Movie\nTwo",2000,javascript:alert(1)\r\n\r\n,2001,\r\n"Movie, One",1999,'
    )
    expect(movies).toHaveLength(2)
    expect(movies[0].name).toBe("Movie, One")
    expect(movies[1].name).toBe("Movie\nTwo")
    expect(movies[1].uri).toBeUndefined()
    expect(() => parseLetterboxdCsv('Name\n"unclosed')).toThrow()
    expect(safeMovieUrl("https://letterboxd.com.evil.example/film/test")).toBeUndefined()
    expect(safeMovieUrl("https://attacker@letterboxd.com/film/test")).toBeUndefined()
    expect(isMovieList([{ id: "1", name: "Movie", year: {} }])).toBe(false)
  })
})
