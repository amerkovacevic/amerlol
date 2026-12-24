// Next.js 16.5 on Windows exports page preload files as `__next.a/b/c.txt`, but the site asks for
// `__next.a.b.c.txt` and gets a 404. This renames them; elsewhere there is nothing to rename.
import fs from "node:fs"
import path from "node:path"

let moved = 0

function flatten(directory, target) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const from = path.join(directory, entry.name)
    const to = `${target}.${entry.name}`
    if (entry.isDirectory()) flatten(from, to)
    else {
      fs.renameSync(from, to)
      moved++
    }
  }
  fs.rmdirSync(directory)
}

function visit(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const child = path.join(directory, entry.name)
    if (entry.name.startsWith("__next.")) flatten(child, child)
    else visit(child)
  }
}

visit("out")
if (moved) console.log(`Renamed ${moved} page preload files.`)
