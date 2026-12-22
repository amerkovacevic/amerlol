"use client"

import * as React from "react"
import { Search } from "lucide-react"
import { ExchangeCard } from "@/components/apps/secret-santa/exchange-card"
import { ExchangeForm } from "@/components/apps/secret-santa/exchange-form"
import { useAppSettings } from "@/components/apps/settings-provider"
import { AuthDialog } from "@/components/auth/auth-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useAsync } from "@/lib/hooks/use-async"
import { loadExchanges } from "@/lib/secret-santa/exchanges"

export function SecretSantaMain() {
  const settings = useAppSettings("secret-santa")
  const { account } = useAuth()
  const uid = account?.uid ?? null
  const { data: exchanges, error, reload } = useAsync(uid ?? "guest", () => loadExchanges(uid))
  const [search, setSearch] = React.useState("")
  const [dialog, setDialog] = React.useState<"create" | "sign-in" | null>(null)

  const wanted = search.trim().toLowerCase()
  const shown = exchanges?.filter(
    (exchange) =>
      (!settings.showMyExchangesOnly ||
        (uid && (exchange.createdBy === uid || exchange.participants.includes(uid)))) &&
      `${exchange.name} ${exchange.description}`.toLowerCase().includes(wanted)
  )

  return (
    <div className="space-y-8">
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Search exchanges"
            placeholder="Search exchanges..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-10"
          />
        </div>
        <Button onClick={() => setDialog(account ? "create" : "sign-in")}>Start an exchange</Button>
      </div>

      {error ? (
        <p role="alert" className="py-8 text-lg">
          The exchanges didn&apos;t load.{" "}
          <button type="button" className="link" onClick={reload}>
            Try again
          </button>
        </p>
      ) : !shown ? (
        <p role="status" className="py-12 text-lg text-muted-foreground">
          Loading exchanges…
        </p>
      ) : shown.length === 0 ? (
        <div className="py-8">
          <p className="display text-3xl font-extrabold">
            {wanted ? "Nothing by that name." : "No exchanges yet."}
          </p>
          {!wanted && (
            <p className="mt-2 text-lg text-muted-foreground">Start one and send your friends here.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          {shown.map((exchange) => (
            <ExchangeCard
              key={exchange.id}
              exchange={exchange}
              uid={uid}
              onChanged={reload}
              onSignIn={() => setDialog("sign-in")}
            />
          ))}
        </div>
      )}

      {account && (
        <Dialog open={dialog === "create"} onOpenChange={(open) => !open && setDialog(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Start an exchange</DialogTitle>
              <DialogDescription>You can draw names once everyone has joined.</DialogDescription>
            </DialogHeader>
            <ExchangeForm
              uid={account.uid}
              defaultBudget={settings.defaultBudget}
              onCancel={() => setDialog(null)}
              onCreated={() => {
                setDialog(null)
                reload()
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      <AuthDialog open={dialog === "sign-in"} onOpenChange={(open) => !open && setDialog(null)} />
    </div>
  )
}
