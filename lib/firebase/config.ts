import { initializeApp, getApps, type FirebaseApp } from "firebase/app"
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth"

/** `npm run dev:local`: a fake database and sign-in on this computer, never the live project. */
export const EMULATED = process.env.NODE_ENV !== "production" && process.env.FIREBASE_EMULATED === "1"

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
}

let app: FirebaseApp
let auth: Auth

// Firebase only runs in the browser; static rendering never touches it.
if (typeof window !== "undefined") {
  app =
    getApps()[0] ??
    initializeApp(EMULATED ? { apiKey: "demo", projectId: "demo-amerlol-audit" } : firebaseConfig)
  auth = getAuth(app)
  if (EMULATED) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true })
}

export { app, auth }
