import { toast } from "sonner"
import { getDataErrorMessage, logUnexpectedError } from "@/lib/firebase/user-facing-errors"

/** Runs a change and tells the person if it didn't work. Resolves to whether it did. */
export async function attempt(action: string, change: () => Promise<unknown>) {
  try {
    await change()
    return true
  } catch (error) {
    logUnexpectedError(action, error)
    toast.error(getDataErrorMessage(error, action))
    return false
  }
}
