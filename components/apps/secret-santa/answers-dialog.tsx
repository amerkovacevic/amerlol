"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAsync } from "@/lib/hooks/use-async"
import { loadAnswers, type Exchange } from "@/lib/secret-santa/exchanges"

interface AnswersDialogProps {
  exchange: Exchange
  open: boolean
  onClose: () => void
}

export function AnswersDialog({ exchange, open, onClose }: AnswersDialogProps) {
  const { data: answers, error, reload } = useAsync(open ? exchange.id : null, () => loadAnswers(exchange.id))
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Everyone&apos;s answers</DialogTitle>
          <DialogDescription>What people said when they joined.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert">
            The answers didn&apos;t load.{" "}
            <button type="button" className="link" onClick={reload}>
              Try again
            </button>
          </p>
        ) : !answers ? (
          <p role="status">Loading answers…</p>
        ) : (
          <ul className="space-y-3">
            {exchange.participants.map((id) => (
              <li key={id} className="rounded-2xl bg-muted p-4">
                <h3 className="font-bold">{exchange.participantNames[id] || "Someone"}</h3>
                <dl className="mt-2 space-y-1">
                  {exchange.customFields.map((question) => (
                    <div key={question.id} className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{question.label}</dt>
                      <dd className="wrap-break-word font-medium">
                        {answers[id]?.[question.id]?.trim() || "Didn't say"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
