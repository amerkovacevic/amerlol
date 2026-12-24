import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore"
import { app } from "./config"

let db: Firestore

// Separate from config.ts so pages that never read data don't download the Firestore SDK.
if (typeof window !== "undefined") {
  db = getFirestore(app)
  if (process.env.FIREBASE_EMULATED === "1") connectFirestoreEmulator(db, "127.0.0.1", 8088)
}

export { db }
