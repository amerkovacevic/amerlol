"use client"

import * as React from "react"
import { Gift, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { AnswersDialog } from "@/components/apps/secret-santa/answers-dialog"
import { JoinDialog } from "@/components/apps/secret-santa/join-dialog"
import { ShareButtons } from "@/components/apps/share-buttons"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { attempt } from "@/lib/attempt"
import {
  deleteExchange,
  drawNames,
  joinExchange,
  leaveExchange,
  type Answers,
  type Exchange,
} from "@/lib/secret-santa/exchanges"

const UNKNOWN_PERSON = "Someone"

export const exchangePath = (exchangeId: string) => `/a/secret-santa/?x=${encodeURIComponent(exchangeId)}`

function formatDate(date: string) {
  if (!date) return "Date TBD"
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

interface ExchangeCardProps {
  exchange: Exchange
  uid: string | null
  onChanged: () => void
  /** Only needed where someone signed out can see the card. */
  onSignIn?: () => void
}

export function ExchangeCard({ exchange, uid, onChanged, onSignIn }: ExchangeCardProps) {
  const [dialog, setDialog] = React.useState<"join" | "answers" | "draw" | "delete" | null>(null)
  const [busy, setBusy] = React.useState(false)
  const joined = uid !== null && exchange.participants.includes(uid)
  const organizer = uid !== null && exchange.createdBy === uid
  const count = exchange.participants.length
  const close = () => setDialog(null)

  const change = async (action: string, run: () => Promise<unknown>, success: string) => {
    setBusy(true)
    const done = await attempt(action, run)
    setBusy(false)
    if (done) {
      toast.success(success)
      onChanged()
    }
    return done
  }
  const join = (answers: Answers) =>
    change("join the exchange", () => joinExchange(uid!, exchange.id, answers), "You're in")

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="min-w-0 flex-1 wrap-break-word text-2xl">{exchange.name}</CardTitle>
          {organizer && (
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 -mt-2 shrink-0"
              aria-label={`Delete ${exchange.name}`}
              onClick={() => setDialog("delete")}
            >
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
            </Button>
          )}
        </div>
        {exchange.description && (
          <CardDescription className="whitespace-pre-line wrap-break-word text-base">
            {exchange.description}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-lg font-bold">{formatDate(exchange.exchangeDate)}</p>
          <p>
            {exchange.budget && `Spend ${exchange.budget}. `}
            {count} {count === 1 ? "person" : "people"} in.
          </p>
          <p className="text-muted-foreground">
            Run by {exchange.createdByName || UNKNOWN_PERSON}.{" "}
            {exchange.drawn ? "Names are drawn." : "Still open to join."}
          </p>
        </div>

        {(joined || organizer) && !exchange.drawn && (
          <div className="space-y-3 border-t pt-4">
            <p>Only people with the link can find this. Send it to whoever should be in.</p>
            <ShareButtons
              path={exchangePath(exchange.id)}
              text={`${exchange.name}. Join and we'll draw names.`}
              quiet
            />
          </div>
        )}

        {count > 0 && (
          <div className="border-t pt-4">
            <h3 className="font-bold">Who&apos;s in</h3>
            <p className="mt-1 wrap-break-word">
              {exchange.participants.map((id) => exchange.participantNames[id] || UNKNOWN_PERSON).join(", ")}
            </p>
            {organizer && exchange.customFields.length > 0 && (
              <Button variant="link" className="mt-2 h-auto p-0" onClick={() => setDialog("answers")}>
                See everyone&apos;s answers
              </Button>
            )}
          </div>
        )}

        {exchange.receiver && <Assignment exchange={exchange} receiver={exchange.receiver} />}

        <div className="flex gap-2 pt-2">
          {organizer && !exchange.drawn && (
            <Button className="flex-1" disabled={busy || count < 2} onClick={() => setDialog("draw")}>
              Draw names
            </Button>
          )}
          {joined ? (
            <Button
              variant="outline"
              className="flex-1"
              disabled={busy || exchange.drawn}
              onClick={() =>
                change("leave the exchange", () => leaveExchange(uid, exchange.id), "You're out")
              }
            >
              Leave
            </Button>
          ) : (
            <Button
              className="flex-1"
              disabled={busy || exchange.drawn}
              onClick={() => {
                if (!uid) onSignIn?.()
                else if (exchange.customFields.length) setDialog("join")
                else void join({})
              }}
            >
              {exchange.drawn ? "Closed" : "Join"}
            </Button>
          )}
        </div>
      </CardContent>

      <JoinDialog exchange={exchange} open={dialog === "join"} onClose={close} onJoin={join} />
      <AnswersDialog exchange={exchange} open={dialog === "answers"} onClose={close} />
      <ConfirmDialog
        open={dialog === "draw"}
        title="Draw names?"
        confirmLabel="Draw names"
        cancelLabel="Not yet"
        onClose={close}
        onConfirm={() => change("draw names", () => drawNames(exchange.id), "Names are drawn")}
      >
        Nobody can join or leave after this, and it can&apos;t be redone.
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "delete"}
        title="Delete it for good?"
        confirmLabel="Delete it"
        cancelLabel="Keep it"
        destructive
        onClose={close}
        onConfirm={() => change("delete the exchange", () => deleteExchange(exchange), "Exchange deleted")}
      >
        {exchange.name} and everyone&apos;s matches are gone after this.
      </ConfirmDialog>
    </Card>
  )
}

/** Who you're buying for, hidden until you ask. */
function Assignment({
  exchange,
  receiver,
}: {
  exchange: Exchange
  receiver: NonNullable<Exchange["receiver"]>
}) {
  const [revealed, setRevealed] = React.useState(false)
  return (
    <div>
      <h3 className="mb-2 font-bold">You&apos;re buying for</h3>
      {revealed ? (
        <div className="rounded-2xl bg-tint p-5 text-tint-foreground" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <p className="display min-w-0 wrap-break-word text-2xl font-extrabold">
              {exchange.participantNames[receiver.id] || UNKNOWN_PERSON}
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0"
              aria-label="Hide assignment"
              onClick={() => setRevealed(false)}
            >
              Hide
            </Button>
          </div>
          {exchange.customFields.length > 0 && (
            <dl className="mt-4 space-y-3">
              {exchange.customFields.map((question) => (
                <div key={question.id}>
                  <dt className="text-sm">{question.label}</dt>
                  <dd className="wrap-break-word font-bold">
                    {receiver.answers[question.id]?.trim() || "Didn't say"}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="flex min-h-20 w-full items-center gap-4 rounded-2xl bg-primary px-5 text-left text-lg font-bold text-primary-foreground hover:brightness-110 focus-visible:outline-hidden focus-visible:ring-4 focus-visible:ring-ring"
          aria-label={`Reveal your assignment for ${exchange.name}`}
          onClick={() => setRevealed(true)}
        >
          <Gift className="h-7 w-7 shrink-0" aria-hidden="true" />
          Unwrap it. Make sure nobody&apos;s looking.
        </button>
      )}
    </div>
  )
}
