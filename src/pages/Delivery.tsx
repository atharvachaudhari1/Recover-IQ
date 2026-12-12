import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react"
import { Link } from "react-router"
import { Load, errorText, type Membership } from "@/components/Load"
import { VoiceDraft } from "@/components/VoiceDraft"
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
    <section>
      <h2>Field activity</h2>
      {failure && <p role="alert">{failure}</p>}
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
            <>
              {items.some((item) => item.latitude_cell !== null) && (
                <Suspense fallback={<p>Loading visit map…</p>}>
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
              <ol>
                {items.map((item) => (
                  <li key={item.id}>
                    <strong>
                      {item.kind} · {item.language}
                    </strong>
                    <p style={{ whiteSpace: "pre-wrap" }}>
                      {item.original_words}
                    </p>
                    <p>
                      Observed {new Date(item.observed_at).toLocaleString()} ·
                      Recorded {new Date(item.accepted_at).toLocaleString()}
                    </p>
                    {item.kind === "visit" && (
                      <>
                        <p>
                          {item.latitude_cell === null
                            ? "Location unavailable"
                            : `Device-reported coarse location ${item.latitude_cell}, ${item.longitude_cell} · Reported accuracy ${item.accuracy_m} m`}
                        </p>
                        <p>
                          {reviews.get(item.id) === "confirmed"
                            ? "Manager-confirmed evidence"
                            : reviews.has(item.id)
                              ? "Evidence insufficient"
                              : "Unreviewed device report"}
                        </p>
                        {canReview &&
                          !item.redacted_at &&
                          !reviews.has(item.id) && (
                            <>
                              <button
                                onClick={() =>
                                  void review(item.id, "confirmed")
                                }
                                disabled={
                                  busy ||
                                  item.accuracy_m === null ||
                                  item.accuracy_m > 1000
                                }
                              >
                                Confirm visit evidence
                              </button>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void review(item.id, "insufficient")
                                }
                              >
                                Mark evidence insufficient
                              </button>
                            </>
                          )}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p>No field records yet.</p>
          )
        }
      </Load>
    </section>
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
    <section>
      <h2>Capture field evidence</h2>
      {lease ? (
        <EvidenceForm member={member} lease={lease} initial={initial} />
      ) : (
        <button
          disabled={busy}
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
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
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
    <form onSubmit={save}>
      <p>
        Use fictional evidence. Offline lease expires{" "}
        {new Date(lease.expires_at).toLocaleString()}.
      </p>
      <label>
        Activity type
        <select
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
        </select>
      </label>
      <label>
        Original language
        <select
          name="language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
        >
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
          <option value="mr">मराठी</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>
        Original words or activity notes
        <textarea
          name="words"
          value={words}
          onChange={(event) => setWords(event.target.value)}
          required
          maxLength={2000}
          rows={5}
        />
      </label>
      {workspaceMode() === "local" ? (
        <VoiceDraft
          caseId={lease.case_id}
          language={language}
          onApply={setWords}
        />
      ) : (
        <p>
          Hosted demo uses typed multilingual notes. Review the original words
          before submitting.
        </p>
      )}
      {kind === "visit" && (
        <>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => {
                setConsent(event.target.checked)
                if (!event.target.checked) setPosition(undefined)
              }}
            />
            Permission recorded to capture coarse device location
          </label>
          <button
            type="button"
            disabled={!consent || busy}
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
            Capture coarse location
          </button>
          {position && (
            <p role="status">
              Coarse device position captured · reported accuracy{" "}
              {position.accuracy} m
            </p>
          )}
        </>
      )}
      <button disabled={busy || Date.parse(lease.expires_at) <= Date.now()}>
        Save field draft
      </button>
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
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
        (data) => {
          if (live) setData(data)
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
  return (
    <>
      <h1>Field sync</h1>
      <p>
        {navigator.onLine ? "Connected" : "Offline"} · drafts require current
        authorization during sync.
      </p>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        <p role="status">Loading saved work…</p>
      ) : (
        <>
          {data.cases.length ? (
            <label>
              Saved case
              <select
                value={caseId}
                onChange={(event) => setCase(event.target.value)}
              >
                <option value="">Choose saved case</option>
                {data.cases.map((item) => (
                  <option key={item.lease.case_id} value={item.lease.case_id}>
                    {item.lease.case_id} · {item.dpd} days overdue
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>Open an assigned case online to prepare field capture.</p>
          )}
          {selected && (
            <EvidenceForm
              key={selected.lease.id}
              member={member}
              lease={selected.lease}
            />
          )}
          <h2>Drafts</h2>
          {data.drafts.length ? (
            <ul>
              {data.drafts.map((item) => (
                <li key={item.action.p_operation}>
                  {item.action.p_kind} · {item.action.p_case} ·{" "}
                  {label(item.outcome)}{" "}
                  <button
                    onClick={() =>
                      void discardDraft(member, item.action.p_operation).catch(
                        (e) => setError(errorText(e)),
                      )
                    }
                  >
                    Remove draft
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No retained drafts.</p>
          )}
          {data.drafts.some((item) => item.outcome === "pending") && (
            <button
              disabled={!navigator.onLine || busy}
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
              Sync now
            </button>
          )}
        </>
      )}
    </>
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
    const body =
      kind === "promise"
        ? {
            amount_minor: String(values.get("amount")),
            due_on: String(values.get("due")),
          }
        : {
            category: String(values.get("category")),
            summary: String(values.get("summary")),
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
    <section>
      <h2>
        {mode === "promise"
          ? "Repayment promises"
          : mode === "dispute"
            ? "Disputes"
            : "Promises and disputes"}
      </h2>
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
      {!mode && (
        <nav>
          <Link to={base + "/promises"}>Repayment promises</Link>
          <Link to={base + "/disputes"}>Disputes</Link>
        </nav>
      )}
      {mode === "promise" && (
        <form onSubmit={(event) => void submit(event, "promise")}>
          <label>
            Amount in paise
            <input
              name="amount"
              type="text"
              inputMode="numeric"
              pattern="[1-9][0-9]{0,14}"
              required
            />
          </label>
          <label>
            Promised payment date
            <input name="due" type="date" required />
          </label>
          <button disabled={busy}>Record repayment promise</button>
        </form>
      )}
      {mode === "dispute" && (
        <form onSubmit={(event) => void submit(event, "dispute")}>
          <label>
            Dispute category
            <select name="category">
              <option value="balance">Balance</option>
              <option value="identity">Account ownership</option>
              <option value="servicing">Servicing</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Describe the issue
            <textarea name="summary" required maxLength={2000} rows={4} />
          </label>
          <button disabled={busy}>Submit dispute</button>
        </form>
      )}
      {mode !== "dispute" && (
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
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    {Number(item.amount_minor) / 100} INR · due {item.due_on} (
                    {item.timezone}) · {label(item.state)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No repayment promises.</p>
            )
          }
        </Load>
      )}
      {mode !== "promise" && (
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
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <strong>
                      {label(item.category)} · {label(item.state)}
                    </strong>
                    <p>{item.summary}</p>
                    {item.resolution && <p>{label(item.resolution)}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No disputes recorded.</p>
            )
          }
        </Load>
      )}
    </section>
  )
}

export function ReviewQueue({ member }: { member: Membership }) {
  const [revision, refresh] = useState(0)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <>
      <h1>Review queue</h1>
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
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
        {(items) =>
          items.length ? (
            <ol>
              {items.map((item) => (
                <li key={item.id}>
                  <strong>{label(item.reason)}</strong> ·{" "}
                  <Link to={`/${member.role}/cases/${item.case_id}`}>
                    Case {item.case_id}
                  </Link>
                  {item.disputes && (
                    <p>
                      {label(item.disputes.category)} · {item.disputes.summary}
                    </p>
                  )}
                  {item.promises && (
                    <p>
                      Promise of {Number(item.promises.amount_minor) / 100} INR
                      due {item.promises.due_on}
                    </p>
                  )}
                  {item.dispute_id &&
                    (member.role === "l1" || item.owner_id === member.id) && (
                      <form
                        onSubmit={async (event) => {
                          event.preventDefault()
                          const resolution = String(
                            new FormData(event.currentTarget).get("resolution"),
                          )
                          setBusy(true)
                          setFeedback("")
                          setError("")
                          try {
                            const { data, error } = await workspaceClient().rpc(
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
                      >
                        <label>
                          Resolution
                          <select name="resolution">
                            <option value="source_reviewed">
                              Source reviewed
                            </option>
                            <option value="corrected_externally">
                              Corrected externally
                            </option>
                            <option value="duplicate">Duplicate</option>
                          </select>
                        </label>
                        <button disabled={busy}>Resolve dispute</button>
                      </form>
                    )}
                </li>
              ))}
            </ol>
          ) : (
            <p>No open review items.</p>
          )
        }
      </Load>
    </>
  )
}
