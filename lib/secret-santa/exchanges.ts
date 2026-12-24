import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore"
import { getProfileName } from "@/lib/account/profile"
import { db } from "@/lib/firebase/db"
import { UserFacingError } from "@/lib/firebase/user-facing-errors"
import { createSecretSantaAssignments } from "@/lib/secret-santa/draw"

export interface Question {
  id: string
  label: string
  type: "text" | "number" | "select"
  required: boolean
  /** The choices, for `select`. */
  options?: string[]
}

/** Question id to answer. */
export type Answers = Record<string, string>

export interface ExchangeDetails {
  name: string
  description: string
  budget: string
  /** YYYY-MM-DD */
  exchangeDate: string
  customFields: Question[]
}

export interface Exchange extends ExchangeDetails {
  id: string
  participants: string[]
  participantNames: Record<string, string>
  drawn: boolean
  createdBy: string
  createdByName: string
  /** Who the signed-in person drew, once names are drawn, and what that person answered. */
  receiver?: { id: string; answers: Answers }
}

const EXCHANGES = "secretSantaExchanges"
const exchangeRef = (exchangeId: string) => doc(db, EXCHANGES, exchangeId)
const assignmentRef = (exchangeId: string, giverId: string) =>
  doc(db, EXCHANGES, exchangeId, "assignments", giverId)
/** Private: only this person, the organizer and whoever drew them can read it. */
const answersRef = (exchangeId: string, participantId: string) =>
  doc(db, EXCHANGES, exchangeId, "answers", participantId)

function toExchange(id: string, data: DocumentData): Exchange {
  return {
    id,
    name: data.name ?? "",
    description: data.description ?? "",
    budget: data.budget ?? "",
    exchangeDate: data.exchangeDate ?? "",
    customFields: data.customFields ?? [],
    participants: data.participants ?? [],
    participantNames: data.participantNames ?? {},
    drawn: data.drawn === true,
    createdBy: data.createdBy ?? "",
    createdByName: data.createdByName ?? "",
  }
}

/** Adds who this person drew. Each participant can read only their own assignment. */
async function withReceiver(exchange: Exchange, uid: string | null): Promise<Exchange> {
  if (!uid || !exchange.drawn || !exchange.participants.includes(uid)) return exchange
  const assignment = await getDoc(assignmentRef(exchange.id, uid))
  const id = assignment.data()?.receiverId as string | undefined
  if (!id) return exchange
  const answers = exchange.customFields.length ? await getDoc(answersRef(exchange.id, id)) : null
  return { ...exchange, receiver: { id, answers: answers?.data()?.answers ?? {} } }
}

/** The exchanges this person joined or runs. An organizer can leave their own, so it takes two queries. */
export async function loadExchanges(uid: string): Promise<Exchange[]> {
  const exchanges = collection(db, EXCHANGES)
  const [joined, organized] = await Promise.all([
    getDocs(query(exchanges, where("participants", "array-contains", uid))),
    getDocs(query(exchanges, where("createdBy", "==", uid))),
  ])
  const mine = new Map(
    [...joined.docs, ...organized.docs].map((entry) => [entry.id, toExchange(entry.id, entry.data())])
  )
  return Promise.all(
    [...mine.values()]
      .sort((a, b) => a.exchangeDate.localeCompare(b.exchangeDate))
      .map((exchange) => withReceiver(exchange, uid))
  )
}

/** One exchange, for whoever has its link. Null when it doesn't exist. */
export async function loadExchange(exchangeId: string, uid: string | null): Promise<Exchange | null> {
  const snapshot = await getDoc(exchangeRef(exchangeId))
  return snapshot.exists() ? withReceiver(toExchange(snapshot.id, snapshot.data()), uid) : null
}

/** Everyone's answers by participant id. Only the organizer may list them. */
export async function loadAnswers(exchangeId: string): Promise<Record<string, Answers>> {
  const snapshot = await getDocs(collection(db, EXCHANGES, exchangeId, "answers"))
  return Object.fromEntries(snapshot.docs.map((entry) => [entry.id, entry.data().answers ?? {}]))
}

async function requireName(uid: string) {
  const name = await getProfileName(uid)
  if (!name) throw new UserFacingError("Set a username or display name in Account Settings first")
  return name
}

export async function createExchange(uid: string, details: ExchangeDetails) {
  const name = await requireName(uid)
  const created = await addDoc(collection(db, EXCHANGES), {
    ...details,
    participants: [uid],
    participantNames: { [uid]: name },
    drawn: false,
    createdBy: uid,
    createdByName: name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return created.id
}

/** Re-reads an exchange inside a transaction, so nobody changes one that was just drawn or deleted. */
function changeOpenExchange(
  exchangeId: string,
  change: (
    exchange: Exchange,
    transaction: Parameters<Parameters<typeof runTransaction>[1]>[0]
  ) => DocumentData
) {
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(exchangeRef(exchangeId))
    if (!snapshot.exists()) throw new UserFacingError("This exchange was deleted")
    const exchange = toExchange(snapshot.id, snapshot.data())
    if (exchange.drawn) throw new UserFacingError("Names have already been drawn")
    transaction.update(snapshot.ref, { ...change(exchange, transaction), updatedAt: serverTimestamp() })
  })
}

export async function joinExchange(uid: string, exchangeId: string, answers: Answers) {
  const name = await requireName(uid)
  await changeOpenExchange(exchangeId, (exchange, transaction) => {
    if (exchange.participants.includes(uid)) throw new UserFacingError("You're already in this exchange")
    if (Object.keys(answers).length) transaction.set(answersRef(exchangeId, uid), { answers })
    return {
      participants: [...exchange.participants, uid],
      participantNames: { ...exchange.participantNames, [uid]: name },
    }
  })
}

export function leaveExchange(uid: string, exchangeId: string) {
  return changeOpenExchange(exchangeId, (exchange, transaction) => {
    if (!exchange.participants.includes(uid)) throw new UserFacingError("You're not in this exchange")
    const { [uid]: _name, ...participantNames } = exchange.participantNames
    transaction.delete(answersRef(exchangeId, uid))
    return {
      participants: exchange.participants.filter((participant) => participant !== uid),
      participantNames,
    }
  })
}

export function drawNames(exchangeId: string) {
  return changeOpenExchange(exchangeId, (exchange, transaction) => {
    for (const [giverId, receiverId] of Object.entries(createSecretSantaAssignments(exchange.participants)))
      transaction.set(assignmentRef(exchangeId, giverId), { receiverId })
    return { drawn: true }
  })
}

export async function deleteExchange(exchange: Exchange) {
  const batch = writeBatch(db)
  exchange.participants.forEach((participantId) => {
    batch.delete(assignmentRef(exchange.id, participantId))
    batch.delete(answersRef(exchange.id, participantId))
  })
  batch.delete(exchangeRef(exchange.id))
  await batch.commit()
}
