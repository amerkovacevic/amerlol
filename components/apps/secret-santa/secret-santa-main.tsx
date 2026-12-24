"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Search } from "lucide-react"
import { ExchangeCard, exchangePath } from "@/components/apps/secret-santa/exchange-card"
import { ExchangeForm } from "@/components/apps/secret-santa/exchange-form"
import { ExchangeView } from "@/components/apps/secret-santa/exchange-view"
import { useAppSettings } from "@/components/apps/settings-provider"
import { AuthDialog } from "@/components/auth/auth-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useAsync } from "@/lib/hooks/use-async"
import { loadExchanges } from "@/lib/secret-santa/exchanges"

export function SecretSantaMain() {
  const exchangeId = useSearchParams()?.get("x")
  // Anything with a slash would point at a different database path.
  if (exchangeId) return <ExchangeView key={exchangeId} exchangeId={exchangeId.replaceAll("/", "")} />
  return <Home />
}

function Home() {
  const { account, loading } = useAuth()
  const [authOpen, setAuthOpen] = React.useState(false)

  if (loading) {
    return (
      <p role="status" className="text-muted-foreground">
        One second…
      </p>
    )
  }
  if (account) return <MyExchanges key={account.uid} uid={account.uid} />
  return (
    <div className="max-w-2xl">
      <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl sm:leading-10">
        Exchanges are invite only.
      </h2>
      <p className="mt-4 text-lg leading-relaxed">
        Got a link? Open it to join. Otherwise sign in to see the exchanges you&apos;re in, or start one and
        send the link to your friends.
      </p>
      <Button size="lg" className="mt-6" onClick={() => setAuthOpen(true)}>
        Sign in
      </Button>
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  )
}

function MyExchanges({ uid }: { uid: string }) {
  const settings = useAppSettings("secret-santa")
  const router = useRouter()
  const { data: exchanges, error, reload } = useAsync(uid, () => loadExchanges(uid))
  const [search, setSearch] = React.useState("")
  const [creating, setCreating] = React.useState(false)

  const wanted = search.trim().toLowerCase()
  const shown = exchanges?.filter((exchange) =>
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
        <Button onClick={() => setCreating(true)}>Start an exchange</Button>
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
            <p className="mt-2 text-lg text-muted-foreground">
              Start one and send your friends the link. If someone else is running it, ask them for theirs.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          {shown.map((exchange) => (
            <ExchangeCard key={exchange.id} exchange={exchange} uid={uid} onChanged={reload} />
          ))}
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Start an exchange</DialogTitle>
            <DialogDescription>You can draw names once everyone has joined.</DialogDescription>
          </DialogHeader>
          <ExchangeForm
            uid={uid}
            defaultBudget={settings.defaultBudget}
            onCancel={() => setCreating(false)}
            onCreated={(exchangeId) => router.push(exchangePath(exchangeId))}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
