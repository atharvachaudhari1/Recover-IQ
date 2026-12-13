import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react"
import { Link } from "react-router"
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react"
import { Load, errorText, type Membership } from "@/components/Load"
import { VoiceDraft } from "@/components/VoiceDraft"
import { CurrencyInput } from "@/components/common/CurrencyInput"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, StatusNotice } from "@/components/common/StateFeedback"
import { StatusPill } from "@/components/data/StatusBadge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  discardDraft,
  fieldChange,
  fieldData,
  queueField,
  rememberCase,
  replayField,
  type FieldLease,
} from "@/offline/fieldDrafts"
import { workspaceClient, workspaceMode } from "@/services/workspace"
import type { Json } from "@/types/database"
import {
  buildReadableRefs,
  formatDateTime,
  formatINR,
  formatLabel,
  formatShortRef,
  paiseStringFromRupees,
} from "@/utils/format"

const VisitMap = lazy(() => import("@/components/VisitMap"))

const labels: Record<string, string> = {
  pending: "Pending sync",
  accepted: "Accepted by server",
  stale_case: "Case changed",
  expired_lease: "Lease expired",
  permission_denied: "Access revoked",
  invalid_observed_time: "Invalid capture time",
}
const label = (status: string) => labels[status] ?? status.replaceAll("_", " ")

const outcome = (result: Json) => {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    typeof result.outcome !== "string"
  )
    throw Error("Invalid server response.")
  return result.outcome
}

export function FieldHistory({
  caseId,
  canReview,
}: {
  caseId: string
  canReview: boolean
}) {
  const [revision, refresh] = useState(0)
  const [failure, setFailure] = useState("")
  const [busy, setBusy] = useState(false)

  async function review(
    activity: string,
    choice: "confirmed" | "insufficient",
  ) {
    setBusy(true)
    setFailure("")
    try {
      const { data, error } = await workspaceClient().rpc(
        "review_field_visit",
        {
          p_activity: activity,
          p_outcome: choice,
        },
      )
      if (error) throw error
      if (data !== "recorded") throw Error(label(data))
      refresh((value) => value + 1)
    } catch (error) {
      setFailure(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <MapPin className="size-4 text-primary" aria-hidden="true" />
          <span>Field activity</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Chronological accepted calls, notes, and GPS visit check-ins.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <StatusNotice message={failure} variant="error" />
        <Load
          key={revision}
          fetchData={async () => {
            const { data, error } = await workspaceClient()
              .from("activities")
              .select(
                "id,kind,language,original_words,observed_at,accepted_at,latitude_cell,longitude_cell,accuracy_m,redacted_at",
              )
              .eq("case_id", caseId)
              .order("accepted_at", { ascending: false })
              .limit(50)
            if (error) throw error
            const visits = data
              .filter((activity) => activity.kind === "visit")
              .map(({ id }) => id)
            if (!visits.length)
              return { items: data, reviews: new Map<string, string>() }
            const reviews = await workspaceClient()
              .from("field_visit_reviews")
              .select("activity_id,outcome")
              .in("activity_id", visits)
            if (reviews.error) throw reviews.error
            return {
              items: data,
              reviews: new Map(
                reviews.data.map((row) => [row.activity_id, row.outcome]),
              ),
            }
          }}
        >
          {({ items, reviews }) =>
            items.length ? (
              <div className="space-y-4">
                {items.some((item) => item.latitude_cell !== null) && (
                  <Suspense
                    fallback={
                      <p className="text-sm text-muted-foreground">
                        Loading visit map…
                      </p>
                    }
                  >
                    <VisitMap
                      observations={items.flatMap((item) =>
                        item.latitude_cell !== null &&
                        item.longitude_cell !== null
                          ? [
                              {
                                id: item.id,
                                latitude: item.latitude_cell,
                                longitude: item.longitude_cell,
                                confirmed: reviews.get(item.id) === "confirmed",
                              },
                            ]
                          : [],
                      )}
                    />
                  </Suspense>
                )}

                <ol className="space-y-3">
                  {items.map((item) => {
                    const visitOutcome = reviews.get(item.id)
                    return (
                      <li
                        key={item.id}
                        className="rounded-lg border border-border bg-secondary/20 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusPill tone="info">
                              {formatLabel(item.kind)}
                            </StatusPill>
                            <StatusPill tone="neutral">
                              {formatLabel(item.language)}
                            </StatusPill>
                          </div>
                          {item.kind === "visit" && (
                            <StatusPill
                              tone={
                                visitOutcome === "confirmed"
                                  ? "success"
                                  : visitOutcome
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {visitOutcome === "confirmed"
                                ? "Manager-confirmed evidence"
                                : visitOutcome
                                  ? "Evidence insufficient"
                                  : "Unreviewed device report"}
                            </StatusPill>
                          )}
                        </div>

                        <p className="mt-2.5 rounded-md border border-border bg-card p-3 text-sm whitespace-pre-wrap text-foreground">
                          {item.original_words}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>Observed {formatDateTime(item.observed_at)}</span>
                          <span>Recorded {formatDateTime(item.accepted_at)}</span>
                          {item.kind === "visit" && (
                            <span>
                              {item.latitude_cell === null
                                ? "Location unavailable"
                                : `Device-reported coarse location ${item.latitude_cell}, ${item.longitude_cell} · Reported accuracy ${item.accuracy_m} m`}
                            </span>
                          )}
                        </div>

                        {item.kind === "visit" &&
                          canReview &&
                          !item.redacted_at &&
                          !reviews.has(item.id) && (
                            <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  void review(item.id, "confirmed")
                                }
                                disabled={
                                  busy ||
                                  item.accuracy_m === null ||
                                  item.accuracy_m > 1000
                                }
                              >
                                <CheckCircle2
                                  className="mr-1.5 size-3.5"
                                  aria-hidden="true"
                                />
                                Confirm visit evidence
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  void review(item.id, "insufficient")
                                }
                              >
                                <XCircle
                                  className="mr-1.5 size-3.5"
                                  aria-hidden="true"
                                />
                                Mark evidence insufficient
                              </Button>
                            </div>
                          )}
                      </li>
                    )
                  })}
                </ol>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No field records yet.
              </p>
            )
          }
        </Load>
      </CardContent>
    </Card>
  )
}

export function FieldCapture({
  member,
  caseId,
  dpd,
  initial = "note",
}: {
  member: Membership
  caseId: string
  dpd: number
  initial?: "note" | "visit"
}) {
  const [lease, setLease] = useState<FieldLease>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <MapPin className="size-4 text-primary" aria-hidden="true" />
          <span>Capture field evidence</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Prepare a time-limited offline field lease, then log borrower notes,
          calls, or consented coarse GPS visits.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {lease ? (
          <EvidenceForm member={member} lease={lease} initial={initial} />
        ) : (
          <div className="space-y-3 rounded-lg border border-dashed border-border bg-secondary/20 p-5 text-center">
            <p className="text-sm text-muted-foreground">
              Issue an 8-hour encrypted offline lease before recording evidence
              in weak-network areas.
            </p>
            <Button
              type="button"
              size="lg"
              disabled={busy}
              className="min-h-11 w-full sm:w-auto"
              onClick={async () => {
                setBusy(true)
                setError("")
                try {
                  const { data, error } = await workspaceClient().rpc(
                    "issue_field_lease",
                    { p_case: caseId },
                  )
                  if (error) throw error
                  if (
                    !data ||
                    typeof data !== "object" ||
                    Array.isArray(data) ||
                    typeof data.id !== "string" ||
                    typeof data.expires_at !== "string" ||
                    typeof data.issued_at !== "string" ||
                    data.case_id !== caseId ||
                    typeof data.case_version !== "number"
                  )
                    throw Error("The server returned an invalid lease.")
                  const issued = {
                    id: data.id,
                    expires_at: data.expires_at,
                    issued_at: data.issued_at,
                    case_id: caseId,
                    case_version: data.case_version,
                  }
                  await rememberCase(member, issued, dpd)
                  setLease(issued)
                } catch (e) {
                  setError(errorText(e))
                } finally {
                  setBusy(false)
                }
              }}
            >
              Prepare field capture
            </Button>
          </div>
        )}
        <StatusNotice message={error} variant="error" />
      </CardContent>
    </Card>
  )
}

function EvidenceForm({
  member,
  lease,
  initial = "note",
}: {
  member: Membership
  lease: FieldLease
  initial?: "note" | "visit"
}) {
  const [kind, setKind] = useState(initial as "note" | "visit" | "call")
  const [consent, setConsent] = useState(false)
  const [position, setPosition] = useState<{
    latitude: number
    longitude: number
    accuracy: number
    observed: string
  }>()
  const [feedback, setFeedback] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [words, setWords] = useState("")
  const [language, setLanguage] = useState("en")

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusy(true)
    setError("")
    setFeedback("")
    try {
      const location = kind === "visit" && consent ? position : undefined
      await queueField(member, lease, {
        p_case: lease.case_id,
        p_lease: lease.id,
        p_operation: crypto.randomUUID(),
        p_kind: kind,
        p_language: String(values.get("language")),
        p_words: String(values.get("words")),
        p_observed_at: location?.observed ?? new Date().toISOString(),
        p_latitude: location?.latitude,
        p_longitude: location?.longitude,
        p_accuracy: location?.accuracy,
      })
      form.reset()
      setWords("")
      setConsent(false)
      setPosition(undefined)
      setFeedback("Draft saved. Open Field sync to check its status.")
      await replayField(member)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5 text-primary" aria-hidden="true" />
          Offline lease expires {formatDateTime(lease.expires_at)}
        </span>
        <span>Synthetic evidence only</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="evidence-kind">Activity type</Label>
          <NativeSelect
            id="evidence-kind"
            value={kind}
            onChange={(e) => {
              const selected = e.target.value
              if (
                selected === "note" ||
                selected === "call" ||
                selected === "visit"
              )
                setKind(selected)
              setPosition(undefined)
            }}
          >
            <option value="note">Note</option>
            <option value="call">Call log</option>
            <option value="visit">Visit check-in</option>
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="evidence-language">Original language</Label>
          <NativeSelect
            id="evidence-language"
            name="language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
            <option value="other">Other</option>
          </NativeSelect>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="evidence-words">Original words or activity notes</Label>
        <Textarea
          id="evidence-words"
          name="words"
          value={words}
          onChange={(event) => setWords(event.target.value)}
          required
          maxLength={2000}
          rows={5}
          placeholder="Record the borrower's actual statement, promised date, or visit summary…"
        />
      </div>

      {workspaceMode() === "local" ? (
        <VoiceDraft
          caseId={lease.case_id}
          language={language}
          onApply={setWords}
        />
      ) : (
        <p className="rounded-md bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          Hosted demo uses typed multilingual notes. Review the original words
          before submitting.
        </p>
      )}

      {kind === "visit" && (
        <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3.5">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-1 size-4 rounded border-input accent-primary"
              checked={consent}
              onChange={(event) => {
                setConsent(event.target.checked)
                if (!event.target.checked) setPosition(undefined)
              }}
            />
            <span>
              Permission recorded to capture coarse device location
            </span>
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={!consent || busy}
            className="min-h-10 w-full sm:w-auto"
            onClick={() => {
              if (!navigator.geolocation) {
                setError("Location is unavailable. You can save without it.")
                return
              }
              setError("")
              setBusy(true)
              navigator.geolocation.getCurrentPosition(
                ({ coords, timestamp }) => {
                  setBusy(false)
                  if (coords.accuracy > 10000) {
                    setError(
                      "Location accuracy is insufficient. You can save without it.",
                    )
                    return
                  }
                  setPosition({
                    latitude: Number(coords.latitude.toFixed(2)),
                    longitude: Number(coords.longitude.toFixed(2)),
                    accuracy: Math.max(1, Math.ceil(coords.accuracy)),
                    observed: new Date(timestamp).toISOString(),
                  })
                },
                () => {
                  setBusy(false)
                  setError(
                    "Location permission or position unavailable. You can save without it.",
                  )
                },
                { maximumAge: 0, timeout: 10000 },
              )
            }}
          >
            <MapPin className="mr-1.5 size-4" aria-hidden="true" />
            Capture coarse location
          </Button>
          {position && (
            <p
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900"
            >
              Coarse device position captured · reported accuracy{" "}
              {position.accuracy} m
            </p>
          )}
        </div>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={busy || Date.parse(lease.expires_at) <= Date.now()}
        className="min-h-11 w-full sm:w-auto"
      >
        Save field draft
      </Button>

      <StatusNotice message={feedback} variant="info" />
      <StatusNotice message={error} variant="error" />
    </form>
  )
}

export function SyncWorkspace({ member }: { member: Membership }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof fieldData>>>()
  const [error, setError] = useState("")
  const [caseId, setCase] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    function reload() {
      void fieldData(member).then(
        (next) => {
          if (live) setData(next)
        },
        (failure) => {
          if (live) setError(errorText(failure))
        },
      )
    }
    reload()
    window.addEventListener(fieldChange, reload)
    return () => {
      live = false
      window.removeEventListener(fieldChange, reload)
    }
  }, [member])

  const selected = data?.cases.find((item) => item.lease.case_id === caseId)
  const online = navigator.onLine

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Field sync
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            AES-GCM encrypted local drafts synchronize once when reconnected
            under active server scope.
          </p>
        </div>
        <StatusPill tone={online ? "success" : "warning"}>
          {online ? (
            <Wifi className="size-3.5" aria-hidden="true" />
          ) : (
            <WifiOff className="size-3.5" aria-hidden="true" />
          )}
          {online ? "Connected" : "Offline"}
        </StatusPill>
      </div>

      <StatusNotice message={error} variant="error" />

      {!data ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading saved work…
        </p>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">
                Prepared Offline Cases ({data.cases.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.cases.length ? (
                <div className="space-y-1.5">
                  <Label htmlFor="sync-saved-case">Saved case</Label>
                  <NativeSelect
                    id="sync-saved-case"
                    value={caseId}
                    onChange={(event) => setCase(event.target.value)}
                  >
                    <option value="">Choose saved case</option>
                    {data.cases.map((item) => (
                      <option
                        key={item.lease.case_id}
                        value={item.lease.case_id}
                      >
                        {formatShortRef(item.lease.case_id)} · {item.dpd} days
                        overdue
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              ) : (
                <EmptyState
                  title="No prepared offline cases"
                  description="Open an assigned case online to prepare field capture."
                />
              )}

              {selected && (
                <div className="border-t border-border pt-4">
                  <EvidenceForm
                    key={selected.lease.id}
                    member={member}
                    lease={selected.lease}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <CardTitle className="text-base font-semibold">
                Drafts ({data.drafts.length})
              </CardTitle>
              {data.drafts.some((item) => item.outcome === "pending") && (
                <Button
                  type="button"
                  size="sm"
                  disabled={!online || busy}
                  onClick={async () => {
                    setBusy(true)
                    setError("")
                    try {
                      await replayField(member)
                    } catch (e) {
                      setError(errorText(e))
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  <RefreshCw
                    className={`mr-1.5 size-3.5 ${busy ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Sync now
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {data.drafts.length ? (
                <ul className="space-y-2.5">
                  {data.drafts.map((item) => (
                    <li
                      key={item.action.p_operation}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/20 p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone="info">
                          {item.action.p_kind}
                        </StatusPill>
                        <RefChip
                          id={item.action.p_case}
                          prefix="CASE"
                          showCopy={false}
                        />
                        <StatusPill
                          tone={
                            item.outcome === "accepted"
                              ? "success"
                              : item.outcome === "pending"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {label(item.outcome)}
                        </StatusPill>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void discardDraft(
                            member,
                            item.action.p_operation,
                          ).catch((e) => setError(errorText(e)))
                        }
                      >
                        <Trash2 className="mr-1 size-3.5" aria-hidden="true" />
                        Remove draft
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No retained drafts.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

export function BorrowerRequests({
  member,
  caseId,
  mode,
}: {
  member: Membership
  caseId: string
  mode?: "promise" | "dispute"
}) {
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const operation = useRef<{ signature: string; id: string }>(undefined)

  async function submit(
    event: FormEvent<HTMLFormElement>,
    kind: "promise" | "dispute",
  ) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    if (busy) return
    setBusy(true)
    setFeedback("")
    setError("")

    let body: { amount_minor: string; due_on: string } | { category: string; summary: string }
    if (kind === "promise") {
      const minorStr = paiseStringFromRupees(String(values.get("amount") ?? ""))
      if (!minorStr) {
        setError("Enter a valid INR promise amount (e.g. 60.00).")
        setBusy(false)
        return
      }
      body = {
        amount_minor: minorStr,
        due_on: String(values.get("due")),
      }
    } else {
      body = {
        category: String(values.get("category")),
        summary: String(values.get("summary")),
      }
    }

    const signature = JSON.stringify([kind, body])
    const id =
      operation.current?.signature === signature
        ? operation.current.id
        : crypto.randomUUID()
    operation.current = { signature, id }
    try {
      const { data, error } = await workspaceClient().rpc(
        "submit_borrower_request",
        { p_case: caseId, p_operation: id, p_kind: kind, p_body: body },
      )
      if (error) throw error
      const result = outcome(data)
      if (result === "accepted") {
        operation.current = undefined
        setFeedback(
          kind === "promise"
            ? "Repayment promise recorded."
            : "Dispute submitted for review.",
        )
        form.reset()
        refresh((n) => n + 1)
      } else setError(label(result))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const base = `/${member.role}/cases/${caseId}`

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            {mode === "dispute" ? (
              <FileWarning className="size-4 text-primary" aria-hidden="true" />
            ) : (
              <CalendarClock
                className="size-4 text-primary"
                aria-hidden="true"
              />
            )}
            <span>
              {mode === "promise"
                ? "Repayment promises"
                : mode === "dispute"
                  ? "Disputes"
                  : "Promises and disputes"}
            </span>
          </CardTitle>
          {!mode && (
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to={base + "/promises"}>Repayment promises</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to={base + "/disputes"}>Disputes</Link>
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <StatusNotice message={feedback} variant="info" />
        <StatusNotice message={error} variant="error" />

        {mode === "promise" && (
          <form
            onSubmit={(event) => void submit(event, "promise")}
            className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="promise-amount-inr">
                  Promised amount (INR ₹)
                </Label>
                <CurrencyInput
                  key={revision}
                  id="promise-amount-inr"
                  name="amount"
                  minMinor={1}
                  required
                  disabled={busy}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="promise-due-date">Promised payment date</Label>
                <Input
                  id="promise-due-date"
                  name="due"
                  type="date"
                  required
                  disabled={busy}
                />
              </div>
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="min-h-10 w-full sm:w-auto"
            >
              Record repayment promise
            </Button>
          </form>
        )}

        {mode === "dispute" && (
          <form
            onSubmit={(event) => void submit(event, "dispute")}
            className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="dispute-category">Dispute category</Label>
              <NativeSelect id="dispute-category" name="category">
                <option value="balance">Balance</option>
                <option value="identity">Account ownership</option>
                <option value="servicing">Servicing</option>
                <option value="other">Other</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dispute-summary">Describe the issue</Label>
              <Textarea
                id="dispute-summary"
                name="summary"
                required
                maxLength={2000}
                rows={4}
                placeholder="Explain the discrepancy or servicing concern…"
              />
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="min-h-10 w-full sm:w-auto"
            >
              Submit dispute
            </Button>
          </form>
        )}

        {mode !== "dispute" && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase">
              Promise History
            </h3>
            <Load
              key={"promise" + revision}
              fetchData={async () => {
                const { data, error } = await workspaceClient()
                  .from("promises")
                  .select("id,due_on,timezone,amount_minor,state")
                  .eq("case_id", caseId)
                  .order("created_at", { ascending: false })
                  .limit(20)
                if (error) throw error
                return data
              }}
            >
              {(items) =>
                items.length ? (
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card p-3 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-navy tabular-nums">
                            {formatINR(item.amount_minor)}
                          </span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            due {item.due_on} ({item.timezone})
                          </span>
                        </div>
                        <StatusPill
                          tone={
                            item.state === "fulfilled"
                              ? "success"
                              : item.state === "broken"
                                ? "danger"
                                : "info"
                          }
                        >
                          {label(item.state)}
                        </StatusPill>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No repayment promises.
                  </p>
                )
              }
            </Load>
          </div>
        )}

        {mode !== "promise" && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase">
              Disputes
            </h3>
            <Load
              key={"dispute" + revision}
              fetchData={async () => {
                const { data, error } = await workspaceClient()
                  .from("disputes")
                  .select("id,category,summary,state,resolution")
                  .eq("case_id", caseId)
                  .order("opened_at", { ascending: false })
                  .limit(20)
                if (error) throw error
                return data
              }}
            >
              {(items) =>
                items.length ? (
                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="space-y-1.5 rounded-md border border-border bg-card p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-xs font-semibold text-navy">
                            {item.category} · {label(item.state)}
                          </strong>
                          <StatusPill
                            tone={
                              item.state === "resolved" ? "success" : "warning"
                            }
                          >
                            {formatLabel(item.state)}
                          </StatusPill>
                        </div>
                        <p className="text-sm text-foreground">
                          {item.summary}
                        </p>
                        {item.resolution && (
                          <p className="text-xs font-medium text-emerald-800">
                            Resolution: {formatLabel(item.resolution)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No disputes recorded.
                  </p>
                )
              }
            </Load>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function ReviewQueue({ member }: { member: Membership }) {
  const [revision, refresh] = useState(0)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<
    "all" | "dispute" | "broken_promise" | "other"
  >("all")

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Review queue
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Triage escalated broken promises, borrower disputes, and allocation or
          reconciliation exceptions.
        </p>
      </div>

      <StatusNotice message={feedback} variant="info" />
      <StatusNotice message={error} variant="error" />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "All Open Items"],
            ["dispute", "Disputes"],
            ["broken_promise", "Broken Promises"],
            ["other", "Other Holds"],
          ] as const
        ).map(([k, txt]) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={filter === k ? "default" : "outline"}
            onClick={() => setFilter(k)}
          >
            {txt}
          </Button>
        ))}
      </div>

      <Load
        key={revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("work_items")
            .select(
              "id,case_id,reason,owner_id,dispute_id,promise_id,disputes(category,summary),promises(amount_minor,due_on)",
            )
            .eq("org_id", member.org_id)
            .is("resolved_at", null)
            .order("created_at")
            .limit(100)
          if (error) throw error
          return data
        }}
      >
        {(items) => {
          const refs = buildReadableRefs(
            items.map((i) => i.case_id),
            "CASE",
          )
          const filtered = items.filter((item) => {
            if (filter === "all") return true
            if (filter === "dispute") return Boolean(item.dispute_id)
            if (filter === "broken_promise")
              return item.reason === "broken_promise"
            return !item.dispute_id && item.reason !== "broken_promise"
          })

          return filtered.length ? (
            <ol className="space-y-3">
              {filtered.map((item) => (
                <li key={item.id}>
                  <Card>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill
                            tone={
                              item.dispute_id
                                ? "warning"
                                : item.reason === "broken_promise"
                                  ? "danger"
                                  : "info"
                            }
                          >
                            <ShieldAlert
                              className="size-3"
                              aria-hidden="true"
                            />
                            {formatLabel(item.reason)}
                          </StatusPill>
                          <Link
                            to={`/${member.role}/cases/${item.case_id}`}
                            className="hover:underline"
                          >
                            <RefChip
                              id={item.case_id}
                              label={refs.get(item.case_id)}
                            />
                          </Link>
                        </div>
                        <Button asChild size="sm" variant="ghost">
                          <Link to={`/${member.role}/cases/${item.case_id}`}>
                            Inspect case
                          </Link>
                        </Button>
                      </div>

                      {item.disputes && (
                        <div className="rounded-md bg-secondary/40 p-3 text-sm">
                          <span className="font-semibold text-navy">
                            {formatLabel(item.disputes.category)}:
                          </span>{" "}
                          {item.disputes.summary}
                        </div>
                      )}

                      {item.promises && (
                        <p className="text-sm text-foreground">
                          Promise of{" "}
                          <strong className="text-navy tabular-nums">
                            {formatINR(item.promises.amount_minor)}
                          </strong>{" "}
                          was due on {item.promises.due_on}.
                        </p>
                      )}

                      {item.dispute_id &&
                        (member.role === "l1" ||
                          item.owner_id === member.id) && (
                          <form
                            onSubmit={async (event) => {
                              event.preventDefault()
                              const resolution = String(
                                new FormData(event.currentTarget).get(
                                  "resolution",
                                ),
                              )
                              setBusy(true)
                              setFeedback("")
                              setError("")
                              try {
                                const { data, error } =
                                  await workspaceClient().rpc(
                                    "resolve_dispute",
                                    {
                                      p_dispute: item.dispute_id!,
                                      p_resolution: resolution,
                                    },
                                  )
                                if (error) throw error
                                const result = outcome(data)
                                if (result !== "resolved")
                                  throw Error(label(result))
                                setFeedback("Dispute resolved.")
                                refresh((n) => n + 1)
                              } catch (e) {
                                setError(errorText(e))
                              } finally {
                                setBusy(false)
                              }
                            }}
                            className="flex flex-wrap items-end gap-3 border-t border-border pt-3"
                          >
                            <div className="w-56 space-y-1">
                              <Label
                                htmlFor={`res-${item.id}`}
                                className="text-xs"
                              >
                                Resolution
                              </Label>
                              <NativeSelect
                                id={`res-${item.id}`}
                                name="resolution"
                                className="h-9 text-xs"
                              >
                                <option value="source_reviewed">
                                  Source reviewed
                                </option>
                                <option value="corrected_externally">
                                  Corrected externally
                                </option>
                                <option value="duplicate">Duplicate</option>
                              </NativeSelect>
                            </div>
                            <Button type="submit" size="sm" disabled={busy}>
                              Resolve dispute
                            </Button>
                          </form>
                        )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState
              icon={<ClipboardCheck className="size-5" />}
              title="No open review items"
              description="Broken promises, borrower disputes, and assignment exceptions will queue here automatically."
            />
          )
        }}
      </Load>
    </div>
  )
}
