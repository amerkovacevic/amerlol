"use client"

import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Gift, Plus, Search, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { useAppSettings } from "@/components/apps/settings-provider"
import { useAuth } from "@/components/auth/auth-provider"
import { AuthDialog } from "@/components/auth/auth-dialog"
import { db } from "@/lib/firebase/db"
import {
  collection,
  query,
  orderBy,
  getDocs,
  getDoc,
  addDoc,
  doc,
  serverTimestamp,
  runTransaction,
  writeBatch,
} from "firebase/firestore"
import { getProfileName } from "@/lib/account/profile"
import { getDataErrorMessage, getErrorCode, logUnexpectedError } from "@/lib/firebase/user-facing-errors"
import { useAsync } from "@/lib/hooks/use-async"
import { createSecretSantaAssignments } from "@/lib/secret-santa/draw"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface CustomField {
  id: string
  label: string
  type: "text" | "number" | "select"
  required: boolean
  options?: string[] // For select type
}

interface Exchange {
  id: string
  name: string
  description: string
  budget: string
  exchangeDate: string
  participants: string[]
  drawn: boolean
  participantNames: Record<string, string>
  legacyAssignments?: Record<string, string>
  customFields?: CustomField[]
  participantResponses?: Record<string, Record<string, string>> // participantId -> { fieldId: value }
  createdBy: string
  createdByName: string
}

const UNKNOWN_PARTICIPANT = "Unknown Participant"

async function queryExchanges() {
  const exchangesRef = collection(db, "secretSantaExchanges")
  try {
    return await getDocs(query(exchangesRef, orderBy("exchangeDate", "asc")))
  } catch (error) {
    // Without the index, fall back to an unordered read and sort below.
    if (getErrorCode(error) !== "failed-precondition") throw error
    return getDocs(exchangesRef)
  }
}

async function loadExchanges(uid: string | null) {
  const snapshot = await queryExchanges()
  const names: Record<string, string> = {}
  const exchanges = snapshot.docs
    .map((entry): Exchange => {
      const data = entry.data()
      Object.assign(names, data.participantNames || {})
      if (data.createdBy && data.createdByName) names[data.createdBy] = data.createdByName
      return {
        id: entry.id,
        name: data.name || "",
        description: data.description || "",
        budget: data.budget || "",
        exchangeDate: data.exchangeDate || "",
        participants: Array.isArray(data.participants) ? data.participants : [],
        drawn: data.drawn || false,
        participantNames: data.participantNames || {},
        legacyAssignments: data.assignments || {},
        customFields: data.customFields || [],
        participantResponses: data.participantResponses || {},
        createdBy: data.createdBy || "",
        createdByName: data.createdByName || "",
      }
    })
    .sort((a, b) => a.exchangeDate.localeCompare(b.exchangeDate))

  // Each participant can read only their own assignment document.
  const assignments: Record<string, string> = {}
  if (uid) {
    await Promise.all(
      exchanges
        .filter((exchange) => exchange.drawn && exchange.participants.includes(uid))
        .map(async (exchange) => {
          const assignment = await getDoc(doc(db, "secretSantaExchanges", exchange.id, "assignments", uid))
          const receiverId = assignment.exists()
            ? (assignment.data().receiverId as string)
            : exchange.legacyAssignments?.[uid]
          if (receiverId) assignments[exchange.id] = receiverId
        })
    )
  }
  return { exchanges, names, assignments }
}

const emptyForm = (budget: string) => ({
  name: "",
  description: "",
  budget,
  exchangeDate: "",
  customFields: [] as CustomField[],
})

/** Validation messages thrown inside transactions are already user-facing. */
const failureMessage = (error: unknown, action: string) =>
  getErrorCode(error) || !(error instanceof Error) ? getDataErrorMessage(error, action) : error.message

export function SecretSantaMain() {
  const settings = useAppSettings("secret-santa")
  const { account } = useAuth()
  const uid = account?.uid ?? null
  const exchangesQuery = useAsync(uid ?? "guest", () => loadExchanges(uid))
  const exchanges = React.useMemo(() => exchangesQuery.data?.exchanges ?? [], [exchangesQuery.data])
  const participantNames = exchangesQuery.data?.names ?? {}
  const userAssignments = exchangesQuery.data?.assignments ?? {}
  const loading = exchangesQuery.loading
  const reload = exchangesQuery.reload
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false)
  const [createDialogOpen, setCreateDialogOpen] = React.useState(false)
  const [joinDialogOpen, setJoinDialogOpen] = React.useState<string | null>(null)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [revealedAssignments, setRevealedAssignments] = React.useState<Record<string, boolean>>({})
  const [viewResponsesOpen, setViewResponsesOpen] = React.useState<string | null>(null)
  const [formData, setFormData] = React.useState(() => emptyForm(""))
  const [joinResponses, setJoinResponses] = React.useState<Record<string, string>>({})

  React.useEffect(() => {
    if (exchangesQuery.error) toast.error(getDataErrorMessage(exchangesQuery.error, "load exchanges"))
  }, [exchangesQuery.error])

  /** Returns the account's public name, or null after telling the user to set one. */
  const requireProfileName = async (uid: string, action: string) => {
    try {
      const name = participantNames[uid] || (await getProfileName(uid))
      if (name) return name
      toast.error(`Please set your display name in Account Settings before ${action} an exchange`)
    } catch {
      toast.error("Failed to verify user profile")
    }
    return null
  }

  const handleCreateExchange = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!account) {
      setAuthDialogOpen(true)
      return
    }
    const displayName = await requireProfileName(account.uid, "creating")
    if (!displayName) return

    try {
      await addDoc(collection(db, "secretSantaExchanges"), {
        ...formData,
        participants: [account.uid],
        drawn: false,
        participantResponses: {},
        participantNames: { [account.uid]: displayName },
        createdBy: account.uid,
        createdByName: displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      toast.success("Exchange created successfully! You've been added as a participant.")
      setCreateDialogOpen(false)
      reload()
    } catch (error) {
      logUnexpectedError("secret-santa:create", error)
      toast.error(
        getErrorCode(error) === "permission-denied"
          ? "Permission denied. Please sign in to create exchanges."
          : "Failed to create exchange"
      )
    }
  }

  const handleJoinExchange = async (exchangeId: string) => {
    if (!account) {
      setAuthDialogOpen(true)
      return
    }
    if (!(await requireProfileName(account.uid, "joining"))) return

    const exchange = exchanges.find((e) => e.id === exchangeId)
    if (!exchange) return

    if (exchange.participants.includes(account.uid)) {
      toast.error("You're already in this exchange")
      return
    }

    if (exchange.drawn) {
      toast.error("Cannot join an exchange after names have been drawn")
      return
    }

    // If there are custom fields, show dialog to fill them out
    if (exchange.customFields && exchange.customFields.length > 0) {
      // Reset responses and open dialog
      const initialResponses: Record<string, string> = {}
      exchange.customFields.forEach((field) => {
        initialResponses[field.id] = ""
      })
      setJoinResponses(initialResponses)
      setJoinDialogOpen(exchangeId)
      return
    }

    // No custom fields, join directly
    await performJoin(exchangeId)
  }

  const performJoin = async (exchangeId: string) => {
    if (!account) return

    try {
      const exchange = exchanges.find((e) => e.id === exchangeId)
      if (!exchange) return

      // Validate required fields
      if (exchange.customFields && exchange.customFields.length > 0) {
        const missingFields: string[] = []
        exchange.customFields.forEach((field) => {
          if (field.required && (!joinResponses[field.id] || joinResponses[field.id].trim() === "")) {
            missingFields.push(field.label)
          }
        })
        if (missingFields.length > 0) {
          toast.error(`Please fill in required fields: ${missingFields.join(", ")}`)
          return
        }
      }

      const displayName = (await requireProfileName(account.uid, "joining")) ?? UNKNOWN_PARTICIPANT
      const exchangeRef = doc(db, "secretSantaExchanges", exchangeId)
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(exchangeRef)
        if (!snapshot.exists()) throw new Error("Exchange no longer exists")
        const current = snapshot.data()
        const participants = Array.isArray(current.participants) ? current.participants : []
        if (current.drawn) throw new Error("Names have already been drawn")
        if (participants.includes(account.uid)) throw new Error("You are already in this exchange")

        transaction.update(exchangeRef, {
          participants: [...participants, account.uid],
          participantNames: { ...(current.participantNames || {}), [account.uid]: displayName },
          participantResponses: {
            ...(current.participantResponses || {}),
            ...(Object.keys(joinResponses).length > 0 ? { [account.uid]: joinResponses } : {}),
          },
          updatedAt: serverTimestamp(),
        })
      })

      toast.success("Joined exchange successfully!")
      setJoinDialogOpen(null)
      setJoinResponses({})
      reload()
    } catch (error) {
      logUnexpectedError("secret-santa:join", error)
      toast.error(failureMessage(error, "join the exchange"))
    }
  }

  const handleLeaveExchange = async (exchangeId: string) => {
    if (!account) {
      setAuthDialogOpen(true)
      return
    }

    try {
      const exchangeRef = doc(db, "secretSantaExchanges", exchangeId)
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(exchangeRef)
        if (!snapshot.exists()) throw new Error("Exchange no longer exists")
        const current = snapshot.data()
        const participants = Array.isArray(current.participants) ? current.participants : []
        if (current.drawn) throw new Error("Names have already been drawn")
        if (!participants.includes(account.uid)) throw new Error("You are not in this exchange")

        const responses = { ...(current.participantResponses || {}) }
        const names = { ...(current.participantNames || {}) }
        delete responses[account.uid]
        delete names[account.uid]
        transaction.update(exchangeRef, {
          participants: participants.filter((participant: string) => participant !== account.uid),
          participantResponses: responses,
          participantNames: names,
          updatedAt: serverTimestamp(),
        })
      })

      toast.success("Left exchange successfully")
      reload()
    } catch (error) {
      logUnexpectedError("secret-santa:leave", error)
      toast.error(failureMessage(error, "leave the exchange"))
    }
  }

  const handleDrawNames = async (exchangeId: string) => {
    if (!account) {
      setAuthDialogOpen(true)
      return
    }

    const exchange = exchanges.find((e) => e.id === exchangeId)
    if (!exchange) return

    if (exchange.createdBy !== account.uid) {
      toast.error("Only the organizer can draw names")
      return
    }

    if (exchange.drawn) {
      toast.error("Names have already been drawn for this exchange")
      return
    }

    if (exchange.participants.length < 2) {
      toast.error("Need at least 2 participants to draw names")
      return
    }

    if (!confirm("Are you sure you want to draw names? This cannot be undone.")) {
      return
    }

    try {
      const exchangeRef = doc(db, "secretSantaExchanges", exchangeId)
      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(exchangeRef)
        if (!snapshot.exists()) throw new Error("Exchange no longer exists")
        const current = snapshot.data()
        if (current.createdBy !== account.uid) throw new Error("Only the organizer can draw names")
        if (current.drawn) throw new Error("Names have already been drawn")

        const participants = Array.isArray(current.participants) ? current.participants : []
        const assignments = createSecretSantaAssignments(participants)
        Object.entries(assignments).forEach(([giverId, receiverId]) => {
          transaction.set(doc(exchangeRef, "assignments", giverId), { receiverId })
        })
        transaction.update(exchangeRef, { drawn: true, updatedAt: serverTimestamp() })
      })

      toast.success("Names drawn successfully! Participants can now view their assignments.")
      reload()
    } catch (error) {
      logUnexpectedError("secret-santa:draw", error)
      toast.error(failureMessage(error, "draw names"))
    }
  }

  const handleDeleteExchange = async (exchangeId: string) => {
    const exchange = exchanges.find((e) => e.id === exchangeId)
    if (!account || !exchange || exchange.createdBy !== account.uid) {
      toast.error("You can only delete exchanges you created")
      return
    }

    if (!confirm("Are you sure you want to delete this exchange? This cannot be undone.")) {
      return
    }

    try {
      const exchangeRef = doc(db, "secretSantaExchanges", exchangeId)
      const batch = writeBatch(db)
      exchange.participants.forEach((participantId) => {
        batch.delete(doc(exchangeRef, "assignments", participantId))
      })
      batch.delete(exchangeRef)
      await batch.commit()
      toast.success("Exchange deleted successfully")
      reload()
    } catch (error) {
      logUnexpectedError("secret-santa:delete", error)
      toast.error("Failed to delete exchange")
    }
  }

  const toggleRevealAssignment = (exchangeId: string) => {
    setRevealedAssignments((prev) => ({
      ...prev,
      [exchangeId]: !prev[exchangeId],
    }))
  }

  const filteredExchanges = React.useMemo(() => {
    let filtered = exchanges.filter(
      (exchange) =>
        !settings.showMyExchangesOnly ||
        Boolean(uid && (exchange.createdBy === uid || exchange.participants.includes(uid)))
    )

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (exchange) =>
          exchange.name.toLowerCase().includes(query) || exchange.description.toLowerCase().includes(query)
      )
    }

    return filtered
  }, [exchanges, searchQuery, settings.showMyExchangesOnly, uid])

  const isUserInExchange = (exchange: Exchange) => Boolean(uid && exchange.participants.includes(uid))
  const canManageExchange = (exchange: Exchange) => Boolean(uid && exchange.createdBy === uid)
  const getUserAssignment = (exchange: Exchange) => (exchange.drawn && userAssignments[exchange.id]) || null

  const formatDate = (dateString: string) => {
    if (!dateString) return "Date TBD"
    try {
      const date = new Date(dateString + "T00:00:00")
      return date.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    } catch {
      return dateString
    }
  }

  const addCustomField = () => {
    const newField: CustomField = {
      id: `field-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      label: "",
      type: "text",
      required: false,
    }
    setFormData({
      ...formData,
      customFields: [...formData.customFields, newField],
    })
  }

  const updateCustomField = (fieldId: string, updates: Partial<CustomField>) => {
    setFormData({
      ...formData,
      customFields: formData.customFields.map((field) =>
        field.id === fieldId ? { ...field, ...updates } : field
      ),
    })
  }

  const removeCustomField = (fieldId: string) => {
    setFormData({
      ...formData,
      customFields: formData.customFields.filter((field) => field.id !== fieldId),
    })
  }

  const updateCustomFieldOptions = (fieldId: string, optionsString: string) => {
    const options = optionsString
      .split(",")
      .map((opt) => opt.trim())
      .filter((opt) => opt.length > 0)
    updateCustomField(fieldId, { options })
  }

  return (
    <div className="space-y-8">
      {/* Actions Bar */}
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            aria-label="Search exchanges"
            placeholder="Search exchanges..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <Dialog
          open={createDialogOpen}
          onOpenChange={(open) => {
            if (open) setFormData(emptyForm(settings.defaultBudget))
            setCreateDialogOpen(open)
          }}
        >
          <DialogTrigger asChild>
            <Button onClick={() => !account && setAuthDialogOpen(true)}>Start an exchange</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Start an exchange</DialogTitle>
              <DialogDescription>You can draw names once everyone has joined.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateExchange} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Friends Secret Santa"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Rules, theme, where you're meeting"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="budget">Budget</Label>
                  <Input
                    id="budget"
                    value={formData.budget}
                    onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                    placeholder="$25"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="exchangeDate">Date *</Label>
                  <Input
                    id="exchangeDate"
                    type="date"
                    value={formData.exchangeDate}
                    onChange={(e) => setFormData({ ...formData, exchangeDate: e.target.value })}
                    min={new Date().toISOString().split("T")[0]}
                    required
                  />
                </div>
              </div>

              {/* Custom Fields Section */}
              <div className="space-y-3 pt-4 border-t">
                <div className="flex items-center justify-between">
                  <Label>Questions for people joining</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addCustomField}>
                    <Plus className="h-4 w-4 mr-1" />
                    Add a question
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Handy for shirt sizes or wishlists. Whoever draws them sees the answers.
                </p>

                {formData.customFields.map((field, index) => (
                  <Card key={field.id} className="bg-muted p-4">
                    <div className="space-y-3">
                      <div className="flex items-start gap-2">
                        <div className="flex-1 space-y-2">
                          <Input
                            placeholder="What's your shirt size?"
                            value={field.label}
                            onChange={(e) => updateCustomField(field.id, { label: e.target.value })}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <Select
                              value={field.type}
                              onValueChange={(value: "text" | "number" | "select") =>
                                updateCustomField(field.id, {
                                  type: value,
                                  options: value === "select" ? [] : undefined,
                                })
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">Text</SelectItem>
                                <SelectItem value="number">Number</SelectItem>
                                <SelectItem value="select">Pick from a list</SelectItem>
                              </SelectContent>
                            </Select>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={field.required}
                                onChange={(e) => updateCustomField(field.id, { required: e.target.checked })}
                                className="rounded"
                              />
                              Required
                            </label>
                          </div>
                          {field.type === "select" && (
                            <Input
                              placeholder="Small, Medium, Large"
                              value={field.options?.join(", ") || ""}
                              onChange={(e) => updateCustomFieldOptions(field.id, e.target.value)}
                            />
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeCustomField(field.id)}
                          className="h-8 w-8"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Start it</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Exchanges List */}
      {loading ? (
        <p role="status" className="py-12 text-lg text-muted-foreground">
          Loading exchanges…
        </p>
      ) : filteredExchanges.length === 0 ? (
        <div className="py-8">
          <p className="display text-3xl font-extrabold">
            {searchQuery ? "Nothing by that name." : "No exchanges yet."}
          </p>
          {!searchQuery && (
            <p className="mt-2 text-lg text-muted-foreground">Start one and send your friends here.</p>
          )}
          {!account && (
            <Button className="mt-5" onClick={() => setAuthDialogOpen(true)}>
              Sign in to start one
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          {filteredExchanges.map((exchange) => {
            const userAssignment = getUserAssignment(exchange)
            const isRevealed = revealedAssignments[exchange.id]

            return (
              <Card key={exchange.id} className="relative">
                <CardHeader>
                  <div className="flex items-start justify-between mb-2">
                    <CardTitle className="flex-1 text-2xl">{exchange.name}</CardTitle>
                    {canManageExchange(exchange) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleDeleteExchange(exchange.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  {exchange.description && (
                    <CardDescription className="whitespace-pre-line break-words text-base">
                      {exchange.description}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-lg font-bold">{formatDate(exchange.exchangeDate)}</p>
                    <p>
                      {exchange.budget && `Spend ${exchange.budget}. `}
                      {exchange.participants.length}{" "}
                      {exchange.participants.length === 1 ? "person" : "people"} in.
                    </p>
                    <p className="text-muted-foreground">
                      {exchange.createdBy && `Run by ${participantNames[exchange.createdBy] || "someone"}. `}
                      {exchange.drawn ? "Names are drawn." : "Still open to join."}
                    </p>
                  </div>

                  {/* Participants List */}
                  {Array.isArray(exchange.participants) && exchange.participants.length > 0 && (
                    <div className="border-t pt-4">
                      <h4 className="font-bold">Who&apos;s in</h4>
                      <p className="mt-1">
                        {exchange.participants.map((id) => participantNames[id] || "Loading…").join(", ")}
                      </p>
                      {canManageExchange(exchange) &&
                        exchange.participantResponses &&
                        Object.keys(exchange.participantResponses).length > 0 && (
                          <Button
                            variant="link"
                            className="mt-2 h-auto p-0"
                            onClick={() => setViewResponsesOpen(exchange.id)}
                          >
                            See everyone&apos;s answers
                          </Button>
                        )}
                    </div>
                  )}

                  {/* Assignment Display */}
                  {exchange.drawn && isUserInExchange(exchange) && userAssignment && (
                    <div>
                      <h4 className="mb-2 font-bold">You&apos;re buying for</h4>
                      {isRevealed ? (
                        <div className="rounded-2xl bg-tint p-5 text-tint-foreground" aria-live="polite">
                          <div className="flex items-start justify-between gap-3">
                            <p className="display min-w-0 break-words text-2xl font-extrabold">
                              {participantNames[userAssignment] || "Loading…"}
                            </p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="shrink-0"
                              onClick={() => toggleRevealAssignment(exchange.id)}
                              aria-label="Hide assignment"
                            >
                              Hide
                            </Button>
                          </div>

                          {exchange.customFields && exchange.customFields.length > 0 && (
                            <dl className="mt-4 space-y-3">
                              {exchange.customFields.map((field) => {
                                const answer =
                                  exchange.participantResponses?.[userAssignment]?.[field.id]?.trim()
                                return (
                                  <div key={field.id}>
                                    <dt className="text-sm">{field.label}</dt>
                                    <dd className="break-words font-bold">{answer || "Didn't say"}</dd>
                                  </div>
                                )
                              })}
                            </dl>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleRevealAssignment(exchange.id)}
                          className="flex min-h-20 w-full items-center gap-4 rounded-2xl bg-primary px-5 text-left text-lg font-bold text-primary-foreground hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
                          aria-label={`Reveal your assignment for ${exchange.name}`}
                        >
                          <Gift className="h-7 w-7 shrink-0" aria-hidden="true" />
                          Unwrap it. Make sure nobody&apos;s looking.
                        </button>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2 pt-2">
                    {canManageExchange(exchange) && !exchange.drawn && (
                      <Button
                        className="flex-1"
                        onClick={() => handleDrawNames(exchange.id)}
                        disabled={exchange.participants.length < 2}
                      >
                        Draw names
                      </Button>
                    )}
                    {isUserInExchange(exchange) ? (
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => handleLeaveExchange(exchange.id)}
                        disabled={exchange.drawn}
                      >
                        Leave
                      </Button>
                    ) : (
                      <Button
                        className="flex-1"
                        onClick={() => handleJoinExchange(exchange.id)}
                        disabled={exchange.drawn || !account}
                      >
                        {exchange.drawn ? "Closed" : "Join"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Join Dialog with Custom Fields */}
      {joinDialogOpen &&
        (() => {
          const exchange = exchanges.find((e) => e.id === joinDialogOpen)
          if (!exchange) return null

          return (
            <Dialog open={!!joinDialogOpen} onOpenChange={(open) => !open && setJoinDialogOpen(null)}>
              <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Join {exchange.name}</DialogTitle>
                  <DialogDescription>
                    {exchange.customFields && exchange.customFields.length > 0
                      ? "A few questions first."
                      : "You can leave any time before names are drawn."}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  {exchange.customFields &&
                    exchange.customFields.map((field) => (
                      <div key={field.id} className="space-y-2">
                        <Label htmlFor={`join-${field.id}`}>
                          {field.label} {field.required && <span className="text-destructive">*</span>}
                        </Label>
                        {field.type === "text" && (
                          <Input
                            id={`join-${field.id}`}
                            value={joinResponses[field.id] || ""}
                            onChange={(e) =>
                              setJoinResponses({ ...joinResponses, [field.id]: e.target.value })
                            }
                            required={field.required}
                            placeholder={`Enter ${field.label.toLowerCase()}`}
                          />
                        )}
                        {field.type === "number" && (
                          <Input
                            id={`join-${field.id}`}
                            type="number"
                            value={joinResponses[field.id] || ""}
                            onChange={(e) =>
                              setJoinResponses({ ...joinResponses, [field.id]: e.target.value })
                            }
                            required={field.required}
                            placeholder={`Enter ${field.label.toLowerCase()}`}
                          />
                        )}
                        {field.type === "select" && (
                          <Select
                            value={joinResponses[field.id] || ""}
                            onValueChange={(value) =>
                              setJoinResponses({ ...joinResponses, [field.id]: value })
                            }
                            required={field.required}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder={`Select ${field.label.toLowerCase()}`} />
                            </SelectTrigger>
                            <SelectContent>
                              {field.options?.map((option) => (
                                <SelectItem key={option} value={option}>
                                  {option}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    ))}
                  <div className="flex justify-end gap-3 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setJoinDialogOpen(null)
                        setJoinResponses({})
                      }}
                    >
                      Cancel
                    </Button>
                    <Button onClick={() => performJoin(joinDialogOpen)}>Join</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )
        })()}

      {/* View Responses Dialog */}
      {viewResponsesOpen &&
        (() => {
          const exchange = exchanges.find((e) => e.id === viewResponsesOpen)
          if (!exchange || !exchange.participantResponses || !exchange.customFields) return null

          return (
            <Dialog open={!!viewResponsesOpen} onOpenChange={(open) => !open && setViewResponsesOpen(null)}>
              <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Everyone's answers</DialogTitle>
                  <DialogDescription>What people said when they joined.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  {exchange.participants.map((participantId) => {
                    const responses = exchange.participantResponses?.[participantId] || {}
                    return (
                      <Card key={participantId} className="bg-muted p-4">
                        <div className="font-medium mb-3">{participantNames[participantId] || "Unknown"}</div>
                        <div className="space-y-2">
                          {exchange.customFields!.map((field) => {
                            const value = responses[field.id] || "—"
                            return (
                              <div key={field.id} className="text-sm">
                                <span className="text-muted-foreground">{field.label}:</span>{" "}
                                <span className="font-medium">{value}</span>
                              </div>
                            )
                          })}
                        </div>
                      </Card>
                    )
                  })}
                </div>
                <div className="flex justify-end pt-4">
                  <Button variant="outline" onClick={() => setViewResponsesOpen(null)}>
                    Close
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )
        })()}

      <AuthDialog open={authDialogOpen} onOpenChange={setAuthDialogOpen} />
    </div>
  )
}
