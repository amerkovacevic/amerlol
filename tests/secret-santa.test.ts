import assert from "node:assert/strict"
import { test } from "vitest"
import { createSecretSantaAssignments } from "../lib/secret-santa/draw"

test("draw creates a complete one-to-one assignment with no self matches", () => {
  for (let size = 2; size <= 100; size++) {
    const participants = Array.from({ length: size }, (_, index) => `person-${index}`)
    const known = new Set(participants)

    for (let attempt = 0; attempt < 100; attempt++) {
      const assignments = createSecretSantaAssignments(participants)
      assert.equal(Object.keys(assignments).length, size)
      assert.equal(new Set(Object.values(assignments)).size, size)
      // One assertion per draw: a million of them made this slow enough to time out.
      const invalid = participants.filter(
        (participant) => assignments[participant] === participant || !known.has(assignments[participant])
      )
      assert.deepEqual(invalid, [])
    }
  }
})

test("draw rejects fewer than two or duplicate participants", () => {
  assert.throws(() => createSecretSantaAssignments([]), /At least two/)
  assert.throws(() => createSecretSantaAssignments(["one"]), /At least two/)
  assert.throws(() => createSecretSantaAssignments(["one", "one"]), /unique/)
})

test("draw does not mutate the participant list", () => {
  const participants = ["a", "b", "c"]
  createSecretSantaAssignments(participants, () => 0)
  assert.deepEqual(participants, ["a", "b", "c"])
})
