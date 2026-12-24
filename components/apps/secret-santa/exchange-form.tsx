"use client"

import * as React from "react"
import { Plus, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { attempt } from "@/lib/attempt"
import { toInputValue } from "@/lib/dates"
import { createExchange, type Question } from "@/lib/secret-santa/exchanges"

/** A question as it's being typed. The choices stay raw text, or commas couldn't be typed. */
type Draft = Omit<Question, "options"> & { choices: string }

const splitChoices = (choices: string) => [
  ...new Set(
    choices
      .split(",")
      .map((choice) => choice.trim())
      .filter(Boolean)
  ),
]

interface ExchangeFormProps {
  uid: string
  defaultBudget: string
  onCancel: () => void
  onCreated: (exchangeId: string) => void
}

export function ExchangeForm({ uid, defaultBudget, onCancel, onCreated }: ExchangeFormProps) {
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [budget, setBudget] = React.useState(defaultBudget)
  const [exchangeDate, setExchangeDate] = React.useState("")
  const [questions, setQuestions] = React.useState<Draft[]>([])
  const [saving, setSaving] = React.useState(false)
  const [today] = React.useState(() => toInputValue(new Date()).slice(0, 10))

  const editQuestion = (id: string, changes: Partial<Draft>) =>
    setQuestions(questions.map((question) => (question.id === id ? { ...question, ...changes } : question)))

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (questions.some((question) => question.type === "select" && splitChoices(question.choices).length < 2))
      return toast.error("Give people at least two choices, separated by commas")

    const customFields = questions.map(({ choices, ...question }): Question => ({
      ...question,
      label: question.label.trim(),
      // Firestore rejects undefined, so only questions with choices get the field at all.
      ...(question.type === "select" ? { options: splitChoices(choices) } : {}),
    }))
    setSaving(true)
    let exchangeId = ""
    const created = await attempt("start the exchange", async () => {
      exchangeId = await createExchange(uid, { name, description, budget, exchangeDate, customFields })
    })
    setSaving(false)
    if (!created) return
    toast.success("It's on. Now send people the link.")
    onCreated(exchangeId)
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Name *</Label>
        <Input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Friends Secret Santa"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Rules, theme, where you're meeting"
          rows={3}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="budget">Budget</Label>
          <Input
            id="budget"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            placeholder="$25"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="exchangeDate">Date *</Label>
          <Input
            id="exchangeDate"
            type="date"
            value={exchangeDate}
            onChange={(event) => setExchangeDate(event.target.value)}
            min={today}
            required
          />
        </div>
      </div>

      <fieldset className="space-y-3 border-t pt-4">
        <div className="flex items-center justify-between gap-3">
          <legend className="float-left text-sm font-medium">Questions for people joining</legend>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setQuestions([
                ...questions,
                { id: crypto.randomUUID(), label: "", type: "text", required: false, choices: "" },
              ])
            }
          >
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            Add a question
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Handy for shirt sizes or wishlists. Only you and whoever draws them see the answers.
        </p>
        {questions.map((question, index) => (
          <div key={question.id} className="space-y-2 rounded-2xl bg-muted p-4">
            <div className="flex items-center gap-2">
              <Input
                aria-label={`Question ${index + 1}`}
                placeholder="What's your shirt size?"
                value={question.label}
                onChange={(event) => editQuestion(question.id, { label: event.target.value })}
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                aria-label={`Remove question ${index + 1}`}
                onClick={() => setQuestions(questions.filter(({ id }) => id !== question.id))}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select
                value={question.type}
                onValueChange={(type: Question["type"]) => editQuestion(question.id, { type })}
              >
                <SelectTrigger aria-label={`Answer type for question ${index + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="select">Pick from a list</SelectItem>
                </SelectContent>
              </Select>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={question.required}
                  onChange={(event) => editQuestion(question.id, { required: event.target.checked })}
                />
                Required
              </label>
            </div>
            {question.type === "select" && (
              <Input
                aria-label={`Choices for question ${index + 1}`}
                placeholder="Small, Medium, Large"
                value={question.choices}
                onChange={(event) => editQuestion(question.id, { choices: event.target.value })}
              />
            )}
          </div>
        ))}
      </fieldset>

      <div className="flex justify-end gap-3 pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Starting…" : "Start it"}
        </Button>
      </div>
    </form>
  )
}
