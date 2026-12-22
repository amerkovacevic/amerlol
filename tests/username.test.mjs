import test from "node:test"
import assert from "node:assert/strict"
import { getUsernameError, normalizeUsernameInput, suggestUsername } from "../lib/account/username.ts"

test("username input removes an @ prefix and unsupported characters", () => {
  assert.equal(normalizeUsernameInput("@@Amer Person!"), "AmerPerson")
  assert.equal(normalizeUsernameInput("amer_lol"), "amer_lol")
})

test("username validation enforces a readable handle", () => {
  assert.match(getUsernameError("ab") || "", /at least 3/)
  assert.match(getUsernameError("amer-lol") || "", /letters, numbers, and underscores/)
  assert.equal(getUsernameError("amer_lol"), null)
})

test("usernames keep accented letters readable and never swallow an email domain", () => {
  assert.equal(normalizeUsernameInput("Đorđe_Kovačević"), "Dorde_Kovacevic")
  assert.equal(normalizeUsernameInput("amer17@example.com"), "amer17")
})

test("suggestions come from the name, then the email, and are always valid or empty", () => {
  assert.equal(suggestUsername("Zayn Al-Hussain", "z@example.com"), "Zayn_Al_Hussain")
  assert.equal(suggestUsername("B", "first.last@example.com"), "first_last")
  assert.equal(suggestUsername("B", "b@example.com"), "")
  assert.equal(suggestUsername(null, null), "")
})
