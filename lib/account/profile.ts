import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type FieldValue,
} from "firebase/firestore"
import { db } from "@/lib/firebase/db"
import { USERNAME_TAKEN_CODE, usernameKey } from "@/lib/account/username"

/**
 * Watches users/{uid}. `data` is undefined when the profile does not exist yet.
 * Site-wide components import this module lazily, so the Firestore SDK only loads once someone signs in.
 */
export function subscribeToProfile(
  uid: string,
  onData: (data: DocumentData | undefined) => void,
  onError: (error: unknown) => void
) {
  return onSnapshot(doc(db, "users", uid), (snapshot) => onData(snapshot.data()), onError)
}

const usernameRef = (username: string) => doc(db, "usernames", usernameKey(username))

/** Whether any account has this username. Works before signing in. */
export async function isUsernameTaken(username: string): Promise<boolean> {
  return (await getDoc(usernameRef(username))).exists()
}

/**
 * Merges fields into users/{uid}, keeping everything else and stamping `createdAt` on first write.
 * A `username` is reserved in the same transaction, and the previous one released. Rejects with
 * code USERNAME_TAKEN_CODE when it belongs to another account; the rules enforce the same.
 */
export async function saveProfile(uid: string, fields: Record<string, string | FieldValue>) {
  const ref = doc(db, "users", uid)
  const claimRef = typeof fields.username === "string" ? usernameRef(fields.username) : null
  await runTransaction(db, async (transaction) => {
    const profile = await transaction.get(ref)
    if (claimRef) {
      const previous: unknown = profile.data()?.username
      const claim = await transaction.get(claimRef)
      if (claim.exists() && claim.data().uid !== uid)
        throw Object.assign(new Error("Username is taken"), { code: USERNAME_TAKEN_CODE })
      const released =
        typeof previous === "string" && previous && usernameKey(previous) !== claimRef.id
          ? await transaction.get(usernameRef(previous))
          : null

      if (!claim.exists()) transaction.set(claimRef, { uid, createdAt: serverTimestamp() })
      if (released?.exists() && released.data().uid === uid) transaction.delete(released.ref)
    }
    transaction.set(
      ref,
      {
        ...fields,
        updatedAt: serverTimestamp(),
        ...(profile.exists() ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true }
    )
  })
}

/** The name other people see for an account: display name, then @username. */
export async function getProfileName(uid: string): Promise<string | null> {
  const profile = (await getDoc(doc(db, "users", uid))).data()
  return profile?.displayName || profile?.username || null
}

/** Resolves many names at once; unknown or unreadable profiles get `fallback`. */
export async function getProfileNames(
  uids: Iterable<string>,
  fallback: string
): Promise<Record<string, string>> {
  const entries = await Promise.all(
    [...new Set(uids)].map(
      async (uid) => [uid, (await getProfileName(uid).catch(() => null)) ?? fallback] as const
    )
  )
  return Object.fromEntries(entries)
}
