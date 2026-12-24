"use client"

import * as React from "react"
import Link from "next/link"
import { ExchangeCard } from "@/components/apps/secret-santa/exchange-card"
import { AuthDialog } from "@/components/auth/auth-dialog"
import { useAuth } from "@/components/auth/auth-provider"
import { useAsync } from "@/lib/hooks/use-async"
import { loadExchange, type Exchange } from "@/lib/secret-santa/exchanges"

function heading(exchange: Exchange, uid: string | null) {
  if (uid && exchange.participants.includes(uid)) return exchange.drawn ? "Names are drawn." : "You're in."
  if (exchange.drawn) return "Names are already drawn."
  return exchange.createdBy === uid ? "This one's yours." : "You're invited."
}

/** One exchange, opened from its invite link. */
export function ExchangeView({ exchangeId }: { exchangeId: string }) {
  const { account, loading } = useAuth()
  const uid = account?.uid ?? null
  const [signingIn, setSigningIn] = React.useState(false)
  const {
    data: exchange,
    error,
    reload,
  } = useAsync(loading ? null : `${exchangeId}:${uid ?? "guest"}`, () => loadExchange(exchangeId, uid))

  return (
    <div data-invite className="max-w-2xl pt-4 sm:pt-8">
      {error ? (
        <>
          <h1 className="text-4xl font-black sm:text-6xl">That didn&apos;t load.</h1>
          <p role="alert" className="mt-4 text-xl">
            Check your connection and{" "}
            <button type="button" className="link" onClick={reload}>
              try again
            </button>
            .
          </p>
        </>
      ) : exchange === undefined ? (
        <p role="status" className="py-16 text-lg text-muted-foreground">
          Finding the exchange…
        </p>
      ) : exchange === null ? (
        <>
          <h1 className="text-4xl font-black sm:text-6xl">This exchange is gone.</h1>
          <p className="mt-4 text-xl">
            Whoever made it deleted it, or the link got cut off when it was pasted.
          </p>
        </>
      ) : (
        <>
          <h1 className="mb-8 text-4xl font-black sm:text-6xl">{heading(exchange, uid)}</h1>
          <ExchangeCard
            exchange={exchange}
            uid={uid}
            onChanged={reload}
            onSignIn={() => setSigningIn(true)}
          />
        </>
      )}
      <Link href="/a/secret-santa/" className="link mt-8 inline-block text-lg">
        {account ? "All your exchanges" : "Start your own"}
      </Link>
      <AuthDialog open={signingIn} onOpenChange={setSigningIn} />
    </div>
  )
}
