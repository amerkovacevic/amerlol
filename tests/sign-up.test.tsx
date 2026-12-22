import * as React from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { AuthDialog } from "../components/auth/auth-dialog"
import { ProfileProvider } from "../components/auth/profile-provider"
import { UsernameOnboarding } from "../components/auth/username-onboarding"

type Account = { uid: string; displayName: string | null; email: string | null }
const mocks = vi.hoisted(() => ({
  account: null as null | { uid: string; displayName: string | null; email: string | null },
  render: () => {},
  create: vi.fn(),
  setDoc: vi.fn(),
  taken: new Set<string>(),
  /** Taken between the availability check and the save. */
  takenLate: new Set<string>(),
  onProfile: (() => {}) as (data: Record<string, unknown> | undefined) => void,
}))
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ account: mocks.account }) }))
vi.mock("@/lib/firebase/config", () => ({ auth: {} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  signInWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: mocks.create,
}))
vi.mock("@/lib/firebase/db", () => ({ db: {} }))
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  serverTimestamp: () => "server-time",
  getDoc: async (ref: string) => ({ exists: () => mocks.taken.has(ref) }),
  // Resolves once the profile write does, like a commit.
  runTransaction: async (_db: unknown, run: (transaction: unknown) => Promise<void>) => {
    const writes: unknown[] = []
    await run({
      get: async (ref: string) => ({
        ref,
        exists: () => mocks.taken.has(ref) || mocks.takenLate.has(ref),
        data: () => (mocks.taken.has(ref) || mocks.takenLate.has(ref) ? { uid: "someone-else" } : undefined),
      }),
      set: (...args: unknown[]) => writes.push(mocks.setDoc(...args)),
      delete: () => {},
    })
    await Promise.all(writes)
  },
  onSnapshot: (_ref: string, next: (snapshot: unknown) => void) => {
    mocks.onProfile = (data) => next({ data: () => data })
    mocks.onProfile(undefined)
    return () => {}
  },
}))

// Like the header, the dialog unmounts the moment an account exists.
function Site() {
  const account = React.useSyncExternalStore(
    (onChange) => {
      mocks.render = onChange
      return () => {}
    },
    () => mocks.account
  )
  return (
    <ProfileProvider>
      {!account && <AuthDialog open onOpenChange={() => {}} />}
      <UsernameOnboarding />
    </ProfileProvider>
  )
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))
const prompt = () => screen.queryByRole("dialog", { name: "Choose your @username" })

beforeEach(() => {
  mocks.account = null
  mocks.taken.clear()
  mocks.takenLate.clear()
  mocks.create.mockReset().mockImplementation(async (_auth: unknown, email: string) => {
    const user: Account = { uid: "new", displayName: null, email }
    mocks.account = user
    mocks.render()
    return { user }
  })
  mocks.setDoc.mockReset().mockResolvedValue(undefined)
})
afterEach(cleanup)

async function signUp(username: string) {
  render(<Site />)
  await userEvent.click(screen.getByRole("button", { name: "Create an account" }))
  if (username) await userEvent.type(screen.getByLabelText("Username"), username)
  await userEvent.type(screen.getByLabelText("Email"), "new@example.com")
  await userEvent.type(screen.getByLabelText("Password"), "secret1")
  await userEvent.click(screen.getByRole("button", { name: "Create account" }))
}

it("saves the username from the sign-up form without a second prompt", async () => {
  let finishSaving = () => {}
  mocks.setDoc.mockImplementation(
    (ref: string) =>
      ref === "users/new" &&
      new Promise<void>((resolve) => {
        finishSaving = resolve
      })
  )
  await signUp("movie_fan")
  await waitFor(() =>
    expect(mocks.setDoc).toHaveBeenCalledWith(
      "users/new",
      { username: "movie_fan", email: "new@example.com", createdAt: "server-time", updatedAt: "server-time" },
      { merge: true }
    )
  )
  await settle()
  expect(prompt()).toBeNull()
  // The save resolves before the live profile shows the new username.
  await act(async () => finishSaving())
  await settle()
  expect(prompt()).toBeNull()
  act(() => mocks.onProfile({ username: "movie_fan" }))
  expect(prompt()).toBeNull()
})

it("does not create an account until the username is valid", async () => {
  await signUp("ab")
  expect(screen.getByRole("alert").textContent).toBe("Use at least 3 characters")
  expect(mocks.create).not.toHaveBeenCalled()
})

it("falls back to the prompt, keeping the typed username, when saving it fails", async () => {
  mocks.setDoc.mockRejectedValueOnce(new Error("offline"))
  await signUp("movie_fan")
  await waitFor(() => expect(prompt()).toBeTruthy())
  expect((screen.getByLabelText("Username") as HTMLInputElement).value).toBe("movie_fan")
})

it("keeps the form open when the account can't be created", async () => {
  mocks.create.mockReset().mockRejectedValue({ code: "auth/email-already-in-use" })
  await signUp("movie_fan")
  await settle()
  expect(mocks.setDoc).not.toHaveBeenCalled()
  expect((screen.getByLabelText("Username") as HTMLInputElement).value).toBe("movie_fan")
})

it("says a username is taken without creating an account", async () => {
  mocks.taken.add("usernames/movie_fan")
  await signUp("Movie_Fan")
  expect((await screen.findByRole("alert")).textContent).toBe("That username is taken. Try another one.")
  expect(mocks.create).not.toHaveBeenCalled()
})

it("asks for another username when someone takes it during sign-up", async () => {
  mocks.takenLate.add("usernames/movie_fan")
  await signUp("movie_fan")
  await waitFor(() => expect(prompt()).toBeTruthy())
  expect(screen.getByRole("alert").textContent).toBe("That username is taken. Try another one.")
  expect(mocks.setDoc).not.toHaveBeenCalled()
})
