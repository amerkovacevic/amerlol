import { signInAnonymously } from "firebase/auth"
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore"
import type { Game, GameDetails, Player } from "@/lib/apps/whos-in"
import { auth } from "@/lib/firebase/config"
import { db } from "@/lib/firebase/db"

const GAMES = "whosInGames"
const gameRef = (gameId: string) => doc(db, GAMES, gameId)
const playersRef = (gameId: string) => collection(db, GAMES, gameId, "players")
const playerRef = (gameId: string, playerId: string) => doc(db, GAMES, gameId, "players", playerId)

function toGame(id: string, data: DocumentData): Game {
  return {
    id,
    title: data.title,
    place: data.place,
    note: data.note,
    startsAt: data.startsAt.toDate(),
    spots: data.spots,
    teamCount: data.teamCount,
    teams: data.teams,
    cancelled: data.cancelled,
    hostId: data.createdBy,
    hostName: data.hostName,
  }
}

const newPlayer = (name: string, going: boolean, addedBy: string) => ({
  name,
  going,
  addedBy,
  joinedAt: serverTimestamp(),
})

/** Watches one game. `onGame` gets null when it doesn't exist. */
export function watchGame(
  gameId: string,
  onGame: (game: Game | null) => void,
  onPlayers: (players: Player[]) => void,
  onError: (error: unknown) => void
) {
  const stops = [
    onSnapshot(
      gameRef(gameId),
      (snapshot) => onGame(snapshot.exists() ? toGame(snapshot.id, snapshot.data()) : null),
      onError
    ),
    onSnapshot(
      playersRef(gameId),
      (snapshot) =>
        onPlayers(
          snapshot.docs.map((entry) => {
            // Your own tap shows immediately, before the server has stamped it.
            const data = entry.data({ serverTimestamps: "estimate" })
            return { id: entry.id, name: data.name, going: data.going, joinedAt: data.joinedAt.toMillis() }
          })
        ),
      onError
    ),
  ]
  return () => stops.forEach((stop) => stop())
}

export async function loadHostedGames(uid: string): Promise<Game[]> {
  const snapshot = await getDocs(query(collection(db, GAMES), where("createdBy", "==", uid)))
  return snapshot.docs
    .map((entry) => toGame(entry.id, entry.data()))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
}

export async function createGame(
  host: { uid: string; name: string },
  details: GameDetails,
  hostPlays: boolean
) {
  const ref = doc(collection(db, GAMES))
  const batch = writeBatch(db)
  batch.set(ref, {
    ...details,
    teams: {},
    cancelled: false,
    createdBy: host.uid,
    hostName: host.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  if (hostPlays) batch.set(playerRef(ref.id, host.uid), newPlayer(host.name, true, host.uid))
  await batch.commit()
  return ref.id
}

export function updateGame(
  gameId: string,
  changes: Partial<GameDetails & Pick<Game, "teams" | "cancelled">>
) {
  return updateDoc(gameRef(gameId), { ...changes, updatedAt: serverTimestamp() })
}

/** Removes the list along with the game. */
export async function deleteGame(gameId: string) {
  const players = await getDocs(playersRef(gameId))
  const batch = writeBatch(db)
  players.docs.forEach((entry) => batch.delete(entry.ref))
  batch.delete(gameRef(gameId))
  await batch.commit()
}

/**
 * Answers for the person holding this device. Without an account they get a silent guest identity, which is
 * what lets them, and nobody else, change their answer later.
 */
export async function answer(gameId: string, name: string, going: boolean) {
  const { uid } = auth.currentUser ?? (await signInAnonymously(auth)).user
  await setDoc(playerRef(gameId, uid), newPlayer(name, going, uid))
}

/** The host adding someone who isn't going to open the link. */
export function addPlayer(gameId: string, name: string, hostId: string) {
  return setDoc(doc(playersRef(gameId)), newPlayer(name, true, hostId))
}

export function removePlayer(gameId: string, playerId: string) {
  return deleteDoc(playerRef(gameId, playerId))
}
