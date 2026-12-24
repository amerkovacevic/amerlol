/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  output: "export",
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
  // Set by the Firebase emulators when they start `next dev` (npm run dev:local).
  env: {
    FIREBASE_EMULATED:
      process.env.NODE_ENV !== "production" && process.env.FIRESTORE_EMULATOR_HOST ? "1" : "",
  },
  // Its reminders edit AGENTS.md on every `next dev`. CI runs npm audit instead.
  experimental: { agentUpgrade: false },
}

module.exports = nextConfig
