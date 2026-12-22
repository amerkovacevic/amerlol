export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 24

/** Turns typed or pasted text into a valid handle: "José" becomes "Jose", an email keeps its first part. */
export function normalizeUsernameInput(value: string): string {
  return value
    .replace(/^@+/, "")
    .replace(/@.*$/, "")
    .normalize("NFD")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .slice(0, USERNAME_MAX_LENGTH)
}

export function getUsernameError(value: string): string | null {
  if (value.length < USERNAME_MIN_LENGTH) {
    return `Use at least ${USERNAME_MIN_LENGTH} characters`
  }
  if (value.length > USERNAME_MAX_LENGTH) {
    return `Use no more than ${USERNAME_MAX_LENGTH} characters`
  }
  if (!/^[a-zA-Z0-9_]+$/.test(value)) {
    return "Use only letters, numbers, and underscores"
  }
  return null
}

/** A starting point from the account's name or email; empty when neither makes a valid username. */
export function suggestUsername(displayName?: string | null, email?: string | null): string {
  for (const source of [displayName, email?.split("@")[0]]) {
    const username = normalizeUsernameInput((source ?? "").trim().replace(/[\s.-]+/g, "_"))
    if (!getUsernameError(username)) return username
  }
  return ""
}

export const USERNAME_TAKEN_CODE = "username-taken"
export const USERNAME_TAKEN_MESSAGE = "That username is taken. Try another one."

/** Usernames are unique regardless of case: @Amer and @amer are the same name. */
export function usernameKey(username: string): string {
  return username.toLowerCase()
}
