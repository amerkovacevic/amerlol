// This suite is run only against a local demo-project emulator, never a live project.
import { readFileSync } from "node:fs"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing"
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore"
import { SETTINGS, defaultSettings } from "../lib/apps/settings"
import { isUsernameTaken, saveProfile } from "../lib/account/profile"

// saveProfile runs as whichever person a test signs in with `as`.
const client = vi.hoisted(() => ({ db: null as unknown }))
vi.mock("@/lib/firebase/db", () => ({
  get db() {
    return client.db
  },
}))

let environment: RulesTestEnvironment
beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST)
    throw new Error("Run npm run test:rules against the demo emulator")
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":")
  environment = await initializeTestEnvironment({
    projectId: "demo-amerlol-audit",
    firestore: {
      host,
      port: Number(port),
      rules: readFileSync("firestore.rules", "utf8"),
    },
  })
}, 30000)
beforeEach(async () => {
  await environment.clearFirestore()
})
afterAll(async () => {
  await environment?.cleanup()
})
const database = (uid?: string) =>
  uid ? environment.authenticatedContext(uid).firestore() : environment.unauthenticatedContext().firestore()
async function seed(path: string, value: Record<string, unknown>) {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), value)
  })
}

describe("account preference access and validation", () => {
  for (const [appId, definition] of Object.entries(SETTINGS)) {
    if (!("collection" in definition)) continue
    const path = `users/alice/${definition.collection}/default`
    it(`${appId}: isolates owners, validates writes, preserves legacy fields and blocks deletion`, async () => {
      const values = defaultSettings(appId as keyof typeof SETTINGS)
      await assertSucceeds(
        setDoc(doc(database("alice"), path), {
          ...values,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
      await assertSucceeds(getDoc(doc(database("alice"), path)))
      await assertFails(getDoc(doc(database("bob"), path)))
      await assertFails(getDoc(doc(database(), path)))
      await assertFails(
        updateDoc(doc(database("bob"), path), {
          ...values,
          updatedAt: serverTimestamp(),
        })
      )
      const firstKey = Object.keys(values)[0]
      await assertFails(
        updateDoc(doc(database("alice"), path), {
          [firstKey]: null,
          updatedAt: serverTimestamp(),
        })
      )
      await assertFails(
        updateDoc(doc(database("alice"), path), {
          surpriseField: "forbidden",
          updatedAt: serverTimestamp(),
        })
      )
      await assertFails(
        updateDoc(doc(database("alice"), path), {
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
      await assertFails(deleteDoc(doc(database("alice"), path)))
      await seed(path, {
        ...values,
        futureField: "keep",
        createdAt: "original",
      })
      await assertSucceeds(
        updateDoc(doc(database("alice"), path), {
          ...values,
          updatedAt: serverTimestamp(),
        })
      )
      expect((await getDoc(doc(database("alice"), path))).data()?.futureField).toBe("keep")
      expect((await getDoc(doc(database("alice"), path))).data()?.createdAt).toBe("original")
    })
  }
  it("rejects invalid ranges and lengths", async () => {
    await assertFails(
      setDoc(doc(database("alice"), "users/alice/lmgtfySettings/default"), {
        redirectDelay: 99999,
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      setDoc(doc(database("alice"), "users/alice/secretSantaSettings/default"), {
        defaultBudget: "x".repeat(51),
        updatedAt: serverTimestamp(),
      })
    )
  })
})

describe("private data and unknown collections", () => {
  it("allows a first Santa participant to add only their own name and responses", async () => {
    const path = "secretSantaExchanges/legacy"
    await seed(path, {
      createdBy: "owner",
      participants: ["owner"],
      drawn: false,
    })
    const ref = doc(database("alice"), path)
    await assertFails(
      updateDoc(ref, {
        participants: ["owner", "alice"],
        participantNames: { owner: "Impersonated", alice: "Alice" },
        participantResponses: {},
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      updateDoc(ref, {
        participants: ["owner", "alice"],
        participantNames: { alice: "Alice" },
        participantResponses: { owner: { gift: "Tampered" } },
        updatedAt: serverTimestamp(),
      })
    )
    await assertSucceeds(
      updateDoc(ref, {
        participants: ["owner", "alice"],
        participantNames: { alice: "Alice" },
        participantResponses: { alice: { gift: "Book" } },
        updatedAt: serverTimestamp(),
      })
    )
  })
  it("denies access to another user's profile and private Santa assignment", async () => {
    await seed("users/alice", { email: "private@example.test" })
    await seed("secretSantaExchanges/exchange/assignments/alice", {
      receiverId: "bob",
    })
    for (const path of ["users/alice", "secretSantaExchanges/exchange/assignments/alice"]) {
      await assertFails(getDoc(doc(database("eve"), path)))
      await assertSucceeds(getDoc(doc(database("alice"), path)))
    }
    // Collections of retired apps have no rules, so they are closed like any unknown path.
    for (const path of ["unknown/item", "games/game", "users/alice/stickrSettings/default"])
      await assertFails(setDoc(doc(database("alice"), path), { value: "no" }))
  })
})

describe("unique usernames", () => {
  const as = (uid?: string) => {
    client.db = database(uid)
    return client.db as ReturnType<typeof database>
  }
  const owner = async (name: string) => (await getDoc(doc(database(), `usernames/${name}`))).data()?.uid

  it("reserves a name for one account, whatever the case", async () => {
    as("alice")
    await saveProfile("alice", { username: "Movie_Fan", email: "a@example.test" })
    expect(await owner("movie_fan")).toBe("alice")
    as("bob")
    expect(await isUsernameTaken("MOVIE_FAN")).toBe(true)
    await expect(saveProfile("bob", { username: "movie_fan" })).rejects.toMatchObject({
      code: "username-taken",
    })
    expect((await getDoc(doc(as("bob"), "users/bob"))).exists()).toBe(false)
  })
  it("releases the old name on a change, and allows re-saving or changing case", async () => {
    as("alice")
    await saveProfile("alice", { username: "first" })
    await saveProfile("alice", { username: "First", displayName: "Alice" })
    await saveProfile("alice", { accentColor: "rose" })
    expect(await owner("first")).toBe("alice")
    await saveProfile("alice", { username: "second" })
    expect(await owner("first")).toBeUndefined()
    as("bob")
    await saveProfile("bob", { username: "first" })
    expect(await owner("first")).toBe("bob")
  })
  it("gives a contested name to exactly one of two simultaneous sign-ups", async () => {
    const save = (uid: string) => {
      as(uid)
      return saveProfile(uid, { username: "wanted" })
    }
    const results = await Promise.allSettled([save("alice"), save("bob")])
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1)
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "username-taken" },
    })
    const winner = results[0].status === "fulfilled" ? "alice" : "bob"
    expect(await owner("wanted")).toBe(winner)
  })
  it("lets existing accounts without a reservation keep saving, and reserves on the next save", async () => {
    await seed("users/alice", { username: "legacy" })
    as("alice")
    await saveProfile("alice", { accentColor: "rose" })
    await saveProfile("alice", { username: "legacy" })
    expect(await owner("legacy")).toBe("alice")
  })
  it("cannot be bypassed by writing directly", async () => {
    as("alice")
    await saveProfile("alice", { username: "alice" })
    const bob = database("bob")
    const alice = database("alice")
    await assertFails(setDoc(doc(bob, "users/bob"), { username: "Alice" }))
    await assertFails(setDoc(doc(bob, "users/bob"), { username: "unreserved" }))
    await assertFails(setDoc(doc(bob, "usernames/alice"), { uid: "bob", createdAt: serverTimestamp() }))
    await assertFails(setDoc(doc(bob, "usernames/hoarded"), { uid: "bob", createdAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(bob, "usernames/alice")))
    await assertFails(deleteDoc(doc(alice, "usernames/alice")))
    await assertFails(getDocs(collection(bob, "usernames")))
    // Taking a second name without giving up the first.
    const hoard = writeBatch(alice)
    hoard.set(doc(alice, "usernames/another"), { uid: "alice", createdAt: serverTimestamp() })
    hoard.update(doc(alice, "users/alice"), { username: "another" })
    await assertFails(hoard.commit())
    await assertFails(setDoc(doc(alice, "users/alice"), { email: "drops the username" }))
  })
})
