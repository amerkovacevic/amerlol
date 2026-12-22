"use client"

import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Answers, Exchange } from "@/lib/secret-santa/exchanges"

interface JoinDialogProps {
  exchange: Exchange
  open: boolean
  onClose: () => void
  onJoin: (answers: Answers) => Promise<boolean>
}

/** The organizer's questions, asked before someone joins. */
export function JoinDialog({ exchange, open, onClose, onJoin }: JoinDialogProps) {
  const [answers, setAnswers] = React.useState<Answers>({})
  const [saving, setSaving] = React.useState(false)
  const answer = (questionId: string, value: string) => setAnswers({ ...answers, [questionId]: value })

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const missing = exchange.customFields.filter(({ id, required }) => required && !answers[id]?.trim())
    if (missing.length) return toast.error(`Still need: ${missing.map(({ label }) => label).join(", ")}`)
    setSaving(true)
    const joined = await onJoin(answers)
    setSaving(false)
    if (joined) onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Join {exchange.name}</DialogTitle>
          <DialogDescription>
            A few questions first. Only the organizer and whoever draws you see your answers.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {exchange.customFields.map((question) => {
            const id = `join-${question.id}`
            return (
              <div key={question.id} className="space-y-2">
                <Label htmlFor={id}>
                  {question.label}
                  {question.required && " *"}
                </Label>
                {question.type === "select" ? (
                  <Select
                    value={answers[question.id] ?? ""}
                    onValueChange={(value) => answer(question.id, value)}
                  >
                    <SelectTrigger id={id}>
                      <SelectValue placeholder="Pick one" />
                    </SelectTrigger>
                    <SelectContent>
                      {question.options?.map((option) => (
                        <SelectItem key={option} value={option}>
                          {option}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={id}
                    type={question.type}
                    value={answers[question.id] ?? ""}
                    onChange={(event) => answer(question.id, event.target.value)}
                    required={question.required}
                  />
                )}
              </div>
            )
          })}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Joining…" : "Join"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
