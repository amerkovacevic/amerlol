import { toast } from "sonner"

/**
 * Copies text and reports the outcome. Clipboard access can be denied (insecure
 * origin, missing permission, unfocused document), so failures are surfaced
 * instead of silently claiming success.
 */
export async function copyText(text: string, successMessage = "Copied to clipboard"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(successMessage)
    return true
  } catch {
    toast.error("Copy failed. Select the text and copy it manually.")
    return false
  }
}
