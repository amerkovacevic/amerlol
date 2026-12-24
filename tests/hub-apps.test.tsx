import { beforeEach, afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { APP_REGISTRY } from "../lib/apps/registry"
import { HubApp } from "../lib/apps/components"

const mocks = vi.hoisted(() => ({
  writes: vi.fn(),
  user: null as null | { uid: string },
  documents: new Map<string, Record<string, unknown>>(),
  listeners: new Map<string, (snapshot: unknown) => void>(),
  search: "",
  push: vi.fn(),
}))
vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    user: mocks.user,
    account: mocks.user,
    loading: false,
  }),
}))
vi.mock("@/components/auth/auth-dialog", () => ({ AuthDialog: () => null }))
vi.mock("@/components/accent-color-provider", () => ({
  useAccentColor: () => ({ color: "teal", saving: false, setColor: vi.fn() }),
}))
vi.mock("@/lib/firebase/db", () => ({ db: {} }))
vi.mock("@/lib/firebase/config", () => ({ app: {}, auth: { currentUser: null } }))
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}))
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock("firebase/firestore", async (original) => ({
  ...(await original<typeof import("firebase/firestore")>()),
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  collection: (_db: unknown, ...path: string[]) => path.join("/"),
  query: (ref: unknown) => ref,
  getDoc: async (ref: string) => ({
    id: ref.split("/").pop(),
    exists: () => mocks.documents.has(ref),
    data: () => mocks.documents.get(ref),
  }),
  getDocs: async () => ({ docs: [], forEach: () => {} }),
  onSnapshot: (ref: string, next: (snapshot: unknown) => void) => {
    mocks.listeners.set(ref, next)
    next({
      exists: () => mocks.documents.has(ref),
      data: () => mocks.documents.get(ref),
    })
    return () => {
      mocks.listeners.delete(ref)
    }
  },
  runTransaction: async (_db: unknown, callback: (transaction: unknown) => Promise<void>) =>
    callback({
      get: async (ref: string) => ({
        exists: () => mocks.documents.has(ref),
        data: () => mocks.documents.get(ref),
      }),
      set: (ref: string, values: Record<string, unknown>) => {
        mocks.writes(ref, values)
        mocks.documents.set(ref, { ...mocks.documents.get(ref), ...values })
        queueMicrotask(() =>
          mocks.listeners.get(ref)?.({
            exists: () => true,
            data: () => mocks.documents.get(ref),
          })
        )
      },
    }),
  setDoc: mocks.writes,
  updateDoc: mocks.writes,
  addDoc: mocks.writes,
  writeBatch: () => ({
    set: mocks.writes,
    update: mocks.writes,
    delete: mocks.writes,
    commit: mocks.writes,
  }),
}))
beforeEach(() => {
  localStorage.clear()
  mocks.writes.mockClear()
  mocks.user = null
  mocks.documents.clear()
  mocks.listeners.clear()
  mocks.search = ""
  mocks.push.mockClear()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
// Apps are code-split, so wait for the lazily loaded app body before interacting.
async function mount(appId: string) {
  const app = APP_REGISTRY.find((entry) => entry.appId === appId)!
  const view = render(<HubApp appId={app.appId} />)
  await waitFor(() => expect(screen.queryByText("Loading app…")).toBeNull(), { timeout: 4000 })
  return view
}
async function openSettings() {
  await userEvent.click(screen.getByRole("tab", { name: "Settings" }))
}
async function overview() {
  await userEvent.click(screen.getByRole("tab", { name: "App" }))
}
async function save() {
  await userEvent.click(screen.getByRole("button", { name: "Save settings" }))
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "Save settings",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true)
  )
}

for (const app of APP_REGISTRY)
  it(`${app.appId}: renders a usable settings panel without writing any app data on visit`, async () => {
    await mount(app.appId)
    expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual([
      app.name,
    ])
    await openSettings()
    await screen.findByRole("button", { name: "Reset preferences" })
    expect(
      screen.queryAllByRole("checkbox").length + screen.queryAllByRole("textbox").length
    ).toBeGreaterThan(0)
    expect(mocks.writes).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

it("embeds playback settings in generated search links and accepts literal percent characters", async () => {
  await mount("lmgtfy")
  await openSettings()
  fireEvent.change(screen.getByLabelText("Animation speed"), {
    target: { value: "2" },
  })
  fireEvent.change(screen.getByLabelText("Delay before search (milliseconds)"), { target: { value: "500" } })
  await userEvent.click(screen.getByRole("checkbox", { name: "Show query during animation" }))
  await save()
  await overview()
  const input = screen.getByLabelText("What did they ask you?")
  fireEvent.change(input, { target: { value: "100% real" } })
  await userEvent.click(screen.getByRole("button", { name: "Make the link" }))
  const url = new URL(document.querySelector("code")!.textContent!)
  expect(url.searchParams.get("q")).toBe("100% real")
  expect(url.searchParams.get("speed")).toBe("2")
  expect(url.searchParams.get("delay")).toBe("500")
  expect(url.searchParams.get("show")).toBe("0")
})

it("preserves an existing watchlist while changing Next Watch preferences", async () => {
  const watchlist = JSON.stringify([
    { id: "sample-old", name: "Existing movie", year: "1999" },
    { id: "real", name: "Another movie", year: "2000" },
  ])
  localStorage.setItem("next-watch-movies-v1", watchlist)
  await mount("next-watch")
  await screen.findByText("1999")
  await openSettings()
  await userEvent.click(screen.getByRole("checkbox", { name: "Show movie release years" }))
  await save()
  await overview()
  expect(screen.queryByText("1999")).toBeNull()
  expect(localStorage.getItem("next-watch-movies-v1")).toBe(watchlist)
})

it("does not overwrite a malformed watchlist on visit", async () => {
  localStorage.setItem("next-watch-movies-v1", "{broken")
  await mount("next-watch")
  await openSettings()
  expect(localStorage.getItem("next-watch-movies-v1")).toBe("{broken")
})

it("asks before clearing a Next Watch list", async () => {
  localStorage.setItem("next-watch-movies-v1", JSON.stringify([{ id: "a", name: "Heat" }]))
  await mount("next-watch")
  await userEvent.click(await screen.findByRole("button", { name: "Clear the list" }))
  await userEvent.click(screen.getByRole("button", { name: "Keep it" }))
  expect(screen.getByRole("button", { name: "Remove Heat" })).toBeTruthy()
  await userEvent.click(screen.getByRole("button", { name: "Clear the list" }))
  await userEvent.click(screen.getByRole("button", { name: "Clear it" }))
  await waitFor(() => expect(localStorage.getItem("next-watch-movies-v1")).toBe("[]"))
})

it("applies Secret Santa's budget only to a new exchange form", async () => {
  mocks.user = { uid: "host" }
  mocks.documents.set("users/host/secretSantaSettings/default", { defaultBudget: "$50" })
  await mount("secret-santa")
  await userEvent.click(screen.getByRole("button", { name: "Start an exchange" }))
  expect((screen.getByLabelText(/Budget/) as HTMLInputElement).value).toBe("$50")
  await userEvent.click(screen.getByRole("button", { name: "Add a question" }))
  expect(screen.getByLabelText("Question 1")).toBeTruthy()
  expect(mocks.writes).not.toHaveBeenCalled()
})

const exchange = {
  name: "Office swap",
  exchangeDate: "2027-12-19",
  participants: ["host"],
  participantNames: { host: "Dana" },
  createdBy: "host",
  createdByName: "Dana",
  drawn: false,
}

it("opens a Secret Santa invite for someone signed out, without a link to pass on", async () => {
  mocks.search = "x=swap"
  mocks.documents.set("secretSantaExchanges/swap", exchange)
  await mount("secret-santa")
  expect(await screen.findByRole("heading", { level: 1, name: "You're invited." })).toBeTruthy()
  expect(screen.getByText("Office swap")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Join" })).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull()
})

it("gives the people in a Secret Santa its link until names are drawn", async () => {
  mocks.user = { uid: "host" }
  mocks.search = "x=swap"
  mocks.documents.set("secretSantaExchanges/swap", exchange)
  await mount("secret-santa")
  expect(await screen.findByRole("heading", { level: 1, name: "You're in." })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy()
  cleanup()
  mocks.documents.set("secretSantaExchanges/swap", { ...exchange, drawn: true })
  await mount("secret-santa")
  expect(await screen.findByRole("heading", { level: 1, name: "Names are drawn." })).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Copy link" })).toBeNull()
})

it("says so when a Secret Santa link leads nowhere", async () => {
  mocks.search = "x=missing"
  await mount("secret-santa")
  expect(await screen.findByRole("heading", { level: 1, name: "This exchange is gone." })).toBeTruthy()
})

it("generates a Let Me Google That link straight from an example query", async () => {
  await mount("lmgtfy")
  await userEvent.click(screen.getByRole("button", { name: "Why is the sky blue?" }))
  const url = new URL(document.querySelector("code")!.textContent!)
  expect(url.searchParams.get("q")).toBe("Why is the sky blue?")
})

it("starts a Who's In game with the preferred number of spots", async () => {
  mocks.user = { uid: "host" }
  mocks.documents.set("users/host/whosInSettings/default", { defaultSpots: 14, hostPlays: false })
  await mount("whos-in")
  expect(((await screen.findByLabelText("How many people")) as HTMLInputElement).value).toBe("14")
  expect((screen.getByRole("checkbox", { name: "I'm playing too" }) as HTMLInputElement).checked).toBe(false)
  expect(mocks.writes).not.toHaveBeenCalled()
})
