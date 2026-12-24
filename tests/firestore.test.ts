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
  query,
  Timestamp,
  where,
} from "firebase/firestore"
import { SETTINGS, defaultSettings } from "../lib/apps/settings"
import {
  deleteExchange,
  drawNames,
  joinExchange,
  leaveExchange,
  loadAnswers,
  loadExchange,
  loadExchanges,
} from "../lib/secret-santa/exchanges"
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
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      updateDoc(ref, {
        participants: ["owner", "alice"],
        participantNames: { alice: "Alice" },
        participantResponses: { alice: { gift: "Public" } },
        updatedAt: serverTimestamp(),
      })
    )
    await assertSucceeds(
      updateDoc(ref, {
        participants: ["owner", "alice"],
        participantNames: { alice: "Alice" },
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

describe("Who's In", () => {
  const guest = (uid: string) =>
    environment.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore()
  const details = (changes: Record<string, unknown> = {}) => ({
    title: "Thursday soccer",
    place: "",
    note: "",
    startsAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    spots: 10,
    teamCount: 2,
    teams: {},
    cancelled: false,
    createdBy: "host",
    hostName: "Host",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...changes,
  })
  const entry = (addedBy: string, changes: Record<string, unknown> = {}) => ({
    name: "Someone",
    going: true,
    addedBy,
    joinedAt: serverTimestamp(),
    ...changes,
  })
  const early = Timestamp.fromMillis(1)
  const game = "whosInGames/g1"
  const seedGame = () => seed(game, { ...details(), createdAt: early, updatedAt: early })

  it("needs an account to host, and accepts only valid games", async () => {
    await assertFails(setDoc(doc(guest("host"), game), details()))
    await assertFails(setDoc(doc(database("mallory"), game), details()))
    for (const bad of [
      { title: "" },
      { spots: 1 },
      { spots: 61 },
      { teamCount: 1 },
      { extra: 1 },
      { startsAt: "soon" },
    ])
      await assertFails(setDoc(doc(database("host"), game), details(bad)))
    // The way the app does it: the game and the host's own spot in one write.
    const host = database("host")
    const batch = writeBatch(host)
    batch.set(doc(host, game), details())
    batch.set(doc(host, `${game}/players/host`), entry("host"))
    await assertSucceeds(batch.commit())
  })

  it("can be opened with the link but not discovered", async () => {
    await seedGame()
    await assertSucceeds(getDoc(doc(database(), game)))
    await assertSucceeds(getDocs(collection(database(), `${game}/players`)))
    await assertFails(getDocs(collection(database("mallory"), "whosInGames")))
    await assertFails(
      getDocs(query(collection(database("mallory"), "whosInGames"), where("createdBy", "==", "host")))
    )
    await assertSucceeds(
      getDocs(query(collection(database("host"), "whosInGames"), where("createdBy", "==", "host")))
    )
  })

  it("lets guests answer only for themselves", async () => {
    await seedGame()
    await assertFails(setDoc(doc(database(), `${game}/players/anna`), entry("anna")))
    await assertFails(setDoc(doc(guest("anna"), `${game}/players/ben`), entry("anna")))
    await assertFails(setDoc(doc(guest("anna"), `whosInGames/missing/players/anna`), entry("anna")))
    await assertSucceeds(setDoc(doc(guest("anna"), `${game}/players/anna`), entry("anna")))
    await assertFails(setDoc(doc(guest("ben"), `${game}/players/anna`), entry("ben", { going: false })))
    await assertFails(deleteDoc(doc(guest("ben"), `${game}/players/anna`)))
    await assertFails(updateDoc(doc(guest("anna"), game), { spots: 20, updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(guest("anna"), `${game}/players/anna`)))
  })

  it("does not let anyone skip the line", async () => {
    await seedGame()
    const mine = `${game}/players/anna`
    await assertFails(setDoc(doc(guest("anna"), mine), entry("anna", { joinedAt: early })))
    await seed(mine, entry("anna", { going: false, joinedAt: early }))
    await assertFails(updateDoc(doc(guest("anna"), mine), { going: true }))
    await assertFails(updateDoc(doc(guest("anna"), mine), { joinedAt: Timestamp.fromMillis(0) }))
    await assertSucceeds(updateDoc(doc(guest("anna"), mine), { going: true, joinedAt: serverTimestamp() }))
  })

  it("lets the host manage the list and delete a full game in one write", async () => {
    await seedGame()
    const host = database("host")
    await assertSucceeds(setDoc(doc(host, `${game}/players/plus-one`), entry("host")))
    await assertSucceeds(
      updateDoc(doc(host, game), { teams: { "plus-one": 0 }, updatedAt: serverTimestamp() })
    )
    await assertFails(updateDoc(doc(host, game), { createdBy: "mallory", updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(database("mallory"), game)))
    for (let index = 0; index < 40; index++) await seed(`${game}/players/p${index}`, entry(`p${index}`))
    const batch = writeBatch(host)
    ;(await getDocs(collection(host, `${game}/players`))).docs.forEach((player) => batch.delete(player.ref))
    batch.delete(doc(host, game))
    await assertSucceeds(batch.commit())
  })
})

describe("Secret Santa answers", () => {
  const path = "secretSantaExchanges/swap"
  const questions = [{ id: "size", label: "Size?", type: "text", required: false }]
  beforeEach(async () => {
    for (const name of ["host", "alice", "bob"]) await seed(`users/${name}`, { username: name })
    await seed(path, {
      name: "Swap",
      exchangeDate: "2027-12-19",
      createdBy: "host",
      participants: ["host"],
      participantNames: { host: "host" },
      customFields: questions,
      drawn: false,
    })
  })
  const as = (uid: string) => {
    client.db = database(uid)
    return uid
  }
  const read = (uid: string | undefined, participant: string) =>
    getDoc(doc(database(uid), `${path}/answers/${participant}`))

  it("keeps them between the person, the organizer and whoever drew them", async () => {
    await joinExchange(as("alice"), "swap", { size: "M" })
    await joinExchange(as("bob"), "swap", { size: "L" })
    expect(JSON.stringify((await getDoc(doc(database(), path))).data())).not.toContain('size":')

    await assertFails(read(undefined, "alice"))
    await assertFails(read("eve", "alice"))
    await assertFails(read("bob", "alice"))
    await assertFails(getDocs(collection(database("bob"), `${path}/answers`)))
    expect((await read("alice", "alice")).data()).toEqual({ answers: { size: "M" } })
    as("host")
    expect(await loadAnswers("swap")).toEqual({ alice: { size: "M" }, bob: { size: "L" } })

    await seed(`${path}/assignments/bob`, { receiverId: "alice" })
    await seed(`${path}/assignments/alice`, { receiverId: "host" })
    await updateDoc(doc(database("host"), path), { drawn: true })
    expect((await loadExchanges(as("bob")))[0].receiver).toEqual({ id: "alice", answers: { size: "M" } })
    expect((await loadExchanges(as("alice")))[0].receiver).toEqual({ id: "host", answers: {} })
    await assertFails(read("alice", "bob"))
    await assertFails(deleteDoc(doc(database("alice"), `${path}/answers/alice`)))
  })

  it("can be opened with the link but only listed by the people in it", async () => {
    const all = (uid?: string) => collection(database(uid), "secretSantaExchanges")
    await seed("secretSantaExchanges/other", { createdBy: "eve", participants: ["eve"], drawn: false })
    await assertSucceeds(getDoc(doc(database(), path)))
    await assertFails(getDocs(all()))
    await assertFails(getDocs(all("alice")))
    await assertFails(getDocs(query(all("alice"), where("createdBy", "==", "host"))))
    await assertFails(getDocs(query(all("alice"), where("participants", "array-contains", "host"))))

    expect(await loadExchanges(as("alice"))).toEqual([])
    expect((await loadExchange("swap", "alice"))?.name).toBe("Swap")
    expect(await loadExchange("missing", "alice")).toBeNull()
    await joinExchange("alice", "swap", {})
    expect((await loadExchanges("alice")).map(({ id }) => id)).toEqual(["swap"])

    // An organizer who isn't taking part still sees their own exchange, once.
    expect((await loadExchanges(as("host"))).map(({ id }) => id)).toEqual(["swap"])
    await leaveExchange("host", "swap")
    expect((await loadExchanges("host")).map(({ id }) => id)).toEqual(["swap"])
  })

  it("only accepts answers from someone joining, and removes them when they leave", async () => {
    const mine = { answers: { size: "M" } }
    await assertFails(setDoc(doc(database("eve"), `${path}/answers/eve`), mine))
    await assertFails(setDoc(doc(database("eve"), `${path}/answers/host`), mine))
    await joinExchange(as("alice"), "swap", { size: "M" })
    await assertFails(setDoc(doc(database("alice"), `${path}/answers/alice`), { answers: { size: "XL" } }))
    await leaveExchange("alice", "swap")
    expect((await read("alice", "alice")).exists()).toBe(false)
    await joinExchange("alice", "swap", { size: "S" })

    as("host")
    await drawNames("swap")
    await deleteExchange((await loadExchanges("host"))[0])
    await environment.withSecurityRulesDisabled(async (context) => {
      for (const name of ["", "/answers/alice", "/assignments/alice", "/assignments/host"])
        expect((await getDoc(doc(context.firestore(), path + name))).exists()).toBe(false)
    })
  })
})
