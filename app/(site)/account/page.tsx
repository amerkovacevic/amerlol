import type { Metadata } from "next"
import { AccountSettings } from "@/components/account/account-settings"

export const metadata: Metadata = { title: "My Account", robots: { index: false } }

export default function AccountPage() {
  return (
    <main id="main" className="wrap max-w-3xl pb-16 pt-10">
      <div className="mb-8">
        <h1 className="text-4xl font-black sm:text-5xl">Your account</h1>
      </div>
      <AccountSettings />
    </main>
  )
}
