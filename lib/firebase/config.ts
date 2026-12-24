import { initializeApp, getApps, type FirebaseApp } from "firebase/app"
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth"

const liveConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
}

// `npm run dev:local` uses a fake database and sign-in on this computer, never the live project.
// Next.js fills FIREBASE_EMULATED in at build time, so none of this reaches the live site.
const firebaseConfig =
  process.env.FIREBASE_EMULATED === "1" ? { apiKey: "demo", projectId: "demo-amerlol-audit" } : liveConfig

let app: FirebaseApp
let auth: Auth

// Firebase only runs in the browser; static rendering never touches it.
if (typeof window !== "undefined") {
  app = getApps()[0] ?? initializeApp(firebaseConfig)
  auth = getAuth(app)
  if (process.env.FIREBASE_EMULATED === "1")
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true })
}

export { app, auth }
