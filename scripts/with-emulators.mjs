// Runs a command against local Firebase emulators: node scripts/with-emulators.mjs <emulators> "<command>"
// They need Java 25+. On Windows an older Java is often the default, so this looks for a newer Temurin one and
// uses it for this command only.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const [only, command] = process.argv.slice(2)
const env = { ...process.env }

if (process.platform === "win32") {
  const root = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Eclipse Adoptium")
  const major = (name) => Number(/^jdk-(\d+)/.exec(name)?.[1] ?? 0)
  const newest = (fs.existsSync(root) ? fs.readdirSync(root) : [])
    .filter((name) => major(name) >= 25)
    .sort((a, b) => major(b) - major(a))[0]
  if (newest) {
    // Windows calls it "Path", and a second spelling would be ignored.
    const key = Object.keys(env).find((name) => name.toLowerCase() === "path") ?? "Path"
    env.JAVA_HOME = path.join(root, newest)
    env[key] = `${path.join(env.JAVA_HOME, "bin")};${env[key] ?? ""}`
  }
}

const cli = "node_modules/firebase-tools/lib/bin/firebase.js"
const options = ["--only", only, "--project", "demo-amerlol-audit", "--config", "firebase.test.json"]
const { status } = spawnSync(process.execPath, [cli, "emulators:exec", ...options, command], {
  env,
  stdio: "inherit",
})
process.exitCode = status ?? 1
