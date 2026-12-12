import { useRef, useState, type FormEvent } from "react"
import { Link } from "react-router"
import { Load, errorText, type Membership } from "@/components/Load"
import { workspaceClient } from "@/services/workspace"
import type { Json } from "@/types/database"

const object = (value: Json | undefined): Record<string, Json | undefined> =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {}
const records = (value: Json | undefined) =>
  Array.isArray(value) ? value.map(object) : []
const display = (value: Json | undefined) =>
  String(value ?? "Unavailable").replaceAll("_", " ")
const amount = (value: Json | undefined) =>
  value == null
    ? "Unavailable"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
      }).format(Number(value) / 100)

function useOperation() {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const [revision, refresh] = useState(0)
  async function run(action: () => Promise<string>) {
    setBusy(true)
    setFeedback("")
    setError("")
    try {
      setFeedback(await action())
      refresh((n) => n + 1)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    revision,
    run,
    status: (
      <>
        {feedback && <p role="status">{feedback}</p>}
        {error && <p role="alert">{error}</p>}
      </>
    ),
  }
}

function ScopeSelect({
  member,
  scope,
  onChange,
}: {
  member: Membership
  scope: string
  onChange: (value: string) => void
}) {
  return (
    <Load
      fetchData={async () => {
        const { data, error } = await workspaceClient()
          .from("membership_scopes")
          .select("branch_id,portfolio_id,branches(code),portfolios(code)")
          .eq("membership_id", member.id)
        if (error) throw error
        return data
      }}
    >
      {(rows) =>
        rows.length > 0 ? (
          <label>
            Branch and portfolio
            <select
              value={scope}
              onChange={(e) => onChange(e.target.value)}
              required
            >
              <option value="">Choose authorized scope</option>
              {rows.map((item) => (
                <option
                  value={item.branch_id + "/" + item.portfolio_id}
                  key={item.branch_id + item.portfolio_id}
                >
                  {item.branches?.code} / {item.portfolios?.code}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No authorized scopes.</p>
        )
      }
    </Load>
  )
}

const assumptions = [
  {
    key: "digital_success_pct",
    label: "Digital response assumption (%)",
    value: 30,
    max: 100,
  },
  {
    key: "field_success_pct",
    label: "Field response assumption (%)",
    value: 45,
    max: 100,
  },
  {
    key: "recovery_pct",
    label: "Amount recovered after a response (%)",
    value: 40,
    max: 100,
  },
  {
    key: "digital_cost_minor",
    label: "Cost per digital action (paise)",
    value: 100,
    max: 999999999,
  },
  {
    key: "field_cost_minor",
    label: "Cost per field visit (paise)",
    value: 25000,
    max: 999999999,
  },
  {
    key: "field_effort_capacity",
    label: "Daily field capacity (effort points)",
    value: 4,
    max: 1000,
  },
  { key: "days", label: "Scenario horizon (days)", value: 7, max: 30, min: 1 },
]

export function Strategies({ member }: { member: Membership }) {
  const [scope, setScope] = useState("")
  const [selected, select] = useState("")
  const op = useOperation()
  return (
    <>
      <h1>Recovery Digital Twin</h1>
      <p>
        Simulation estimates use a frozen local cohort and assumptions supplied
        below.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const [branch, portfolio] = scope.split("/")
          void op.run(async () => {
            const { data, error } = await workspaceClient().rpc(
              "run_strategy_simulation",
              {
                p_org: member.org_id,
                p_branch: branch,
                p_portfolio: portfolio,
                p_seed: Number(form.get("seed")),
                p_assumptions: Object.fromEntries(
                  assumptions.map((item) => [
                    item.key,
                    Number(form.get(item.key)),
                  ]),
                ),
              },
            )
            if (error) throw error
            select(data)
            return "Strategy comparison saved."
          })
        }}
      >
        <ScopeSelect member={member} scope={scope} onChange={setScope} />
        <label>
          Random seed
          <input
            name="seed"
            type="number"
            step="1"
            min="0"
            max="2147483647"
            defaultValue="21"
            required
          />
        </label>
        {assumptions.map((item) => (
          <label key={item.key}>
            {item.label}
            <input
              name={item.key}
              type="number"
              step="1"
              min={item.min ?? 0}
              max={item.max}
              defaultValue={item.value}
              required
            />
          </label>
        ))}
        <button disabled={!scope || op.busy}>Compare strategies</button>
      </form>
      {op.status}
      <Load
        key={op.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("strategy_runs")
            .select("id,seed,results,snapshot_hash,created_at")
            .eq("org_id", member.org_id)
            .order("created_at", { ascending: false })
            .limit(30)
          if (error) throw error
          return data
        }}
      >
        {(runs) => {
          const run = runs.find((item) => item.id === selected) ?? runs[0]
          return run ? (
            <section>
              <h2>Saved simulations</h2>
              <label>
                Run
                <select
                  value={run.id}
                  onChange={(event) => select(event.target.value)}
                >
                  {runs.map((item) => (
                    <option key={item.id} value={item.id}>
                      {new Date(item.created_at).toLocaleString()} · seed{" "}
                      {item.seed}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={op.busy}
                onClick={() =>
                  void op.run(async () => {
                    const { data, error } = await workspaceClient().rpc(
                      "replay_strategy_simulation",
                      { p_run: run.id },
                    )
                    if (error) throw error
                    return JSON.stringify(data) === JSON.stringify(run.results)
                      ? "Frozen simulation reproduced."
                      : "Replay differs from saved results."
                  })
                }
              >
                Replay frozen simulation
              </button>
              <p>
                Snapshot <code>{run.snapshot_hash}</code>
              </p>
              {Object.entries(object(run.results)).length ? (
                Object.entries(object(run.results)).map(([name, row]) => {
                  const result = object(row)
                  return (
                    <article key={name}>
                      <h3>{display(name)}</h3>
                      <p>
                        Estimated recovery{" "}
                        {amount(result.estimated_recovered_minor)} · range{" "}
                        {amount(result.min_recovered_minor)} to{" "}
                        {amount(result.max_recovered_minor)}
                      </p>
                      <p>
                        Estimated cost {amount(result.estimated_cost_minor)} ·{" "}
                        {display(result.trials)} trials
                      </p>
                      <p>
                        {display(result.field_visits)} field visits ·{" "}
                        {display(result.field_effort)} field effort points ·{" "}
                        {display(result.digital_contacts)} digital actions
                      </p>
                      <p>
                        {display(result.held_or_ineligible)} held or ineligible
                        · {display(result.capacity_review)} beyond modeled
                        capacity
                      </p>
                    </article>
                  )
                })
              ) : (
                <p>
                  No eligible open cases were available in the frozen cohort.
                </p>
              )}
            </section>
          ) : (
            <p>No simulation runs saved.</p>
          )
        }}
      </Load>
    </>
  )
}

export function Learning({ member }: { member: Membership }) {
  const [scope, setScope] = useState("")
  const [candidate, setCandidate] = useState("")
  const [preview, setPreview] = useState<Json>(null)
  const op = useOperation()
  function evaluate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const [branch, portfolio] = scope.split("/")
    void op.run(async () => {
      const config: Json = JSON.parse(candidate)
      const binding = {
        p_org: member.org_id,
        p_branch: branch,
        p_portfolio: portfolio,
        p_config: config,
      }
      if (
        submitter instanceof HTMLButtonElement &&
        submitter.name === "propose"
      ) {
        const expiry = new Date(String(form.get("expires")))
        if (Number.isNaN(expiry.valueOf()))
          throw Error("Set an expiry for the policy proposal.")
        const { error } = await workspaceClient().rpc("propose_learning", {
          ...binding,
          p_expires: expiry.toISOString(),
        })
        if (error) throw error
        return "Candidate proposed for independent L1 approval."
      }
      const { data, error } = await workspaceClient().rpc(
        "evaluate_learning",
        binding,
      )
      if (error) throw error
      setPreview(data)
      return "Retrospective comparison calculated."
    })
  }
  return (
    <>
      <h1>Policy learning</h1>
      <p>
        Compare candidate rules against stored assessments and verified local
        postings.
      </p>
      <form onSubmit={evaluate}>
        <ScopeSelect
          member={member}
          scope={scope}
          onChange={(value) => {
            setScope(value)
            setCandidate("")
            setPreview(null)
          }}
        />
        {scope && (
          <Load
            key={scope + op.revision}
            fetchData={async () => {
              const [branch, portfolio] = scope.split("/")
              const { data, error } = await workspaceClient()
                .from("policy_versions")
                .select("id,state,config")
                .eq("org_id", member.org_id)
                .eq("branch_id", branch)
                .eq("portfolio_id", portfolio)
                .order("created_at", { ascending: false })
              if (error) throw error
              return data
            }}
          >
            {(items) => (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const active = items.find((v) => v.state === "active")
                    if (active)
                      setCandidate(JSON.stringify(active.config, null, 2))
                  }}
                  disabled={!items.some((v) => v.state === "active")}
                >
                  Load current policy
                </button>
                {items.some((v) => v.state === "superseded") && (
                  <label>
                    Rollback source
                    <select name="rollback">
                      <option value="">
                        Choose an earlier approved version
                      </option>
                      {items
                        .filter((v) => v.state === "superseded")
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.id}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <button
                  type="button"
                  disabled={op.busy}
                  onClick={(event) => {
                    const values = new FormData(event.currentTarget.form!)
                    void op.run(async () => {
                      const source = String(values.get("rollback") ?? "")
                      const expiry = new Date(String(values.get("expires")))
                      if (!source || Number.isNaN(expiry.valueOf()))
                        throw Error("Choose an earlier version and expiry.")
                      const { error } = await workspaceClient().rpc(
                        "propose_rollback",
                        { p_version: source, p_expires: expiry.toISOString() },
                      )
                      if (error) throw error
                      return "Rollback proposed for independent L1 approval."
                    })
                  }}
                >
                  Propose rollback
                </button>
              </>
            )}
          </Load>
        )}
        <label>
          Candidate policy JSON
          <textarea
            value={candidate}
            rows={10}
            onChange={(e) => setCandidate(e.target.value)}
            required
          />
        </label>
        <label>
          Proposal expires (local time)
          <input type="datetime-local" name="expires" />
        </label>
        <button disabled={!scope || op.busy}>Compare candidate</button>{" "}
        <button name="propose" disabled={!scope || op.busy}>
          Propose evaluated candidate
        </button>
      </form>
      {op.status}
      {preview && (
        <section>
          <h2>Retrospective comparison</h2>
          <p>
            {display(object(preview).sample_size)} scored cases ·{" "}
            {display(object(preview).posted_sample)} with verified local
            postings.
          </p>
          <p>
            Mean priority {display(object(preview).baseline_mean)} current ·{" "}
            {display(object(preview).candidate_mean)} candidate
          </p>
          <p>
            Changed priority on {display(object(preview).changed_priority)}{" "}
            cases. Use a measured pilot to evaluate changes in recovery
            outcomes.
          </p>
        </section>
      )}
      <Load
        key={op.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("policy_evaluations")
            .select("proposal_id,summary")
            .eq("org_id", member.org_id)
            .order("created_at", { ascending: false })
            .limit(20)
          if (error) throw error
          return data
        }}
      >
        {(items) =>
          items.length > 0 && (
            <section>
              <h2>Evaluated proposals</h2>
              <ul>
                {items.map((item) => (
                  <li key={item.proposal_id}>
                    {item.proposal_id} ·{" "}
                    {display(object(item.summary).sample_size)} scored cases ·{" "}
                    {display(object(item.summary).changed_priority)} changed
                  </li>
                ))}
              </ul>
              <Link to="/l1/policies">Open independent policy approval</Link>
            </section>
          )
        }
      </Load>
    </>
  )
}

export function Support({
  member,
  caseId,
  form,
}: {
  member: Membership
  caseId: string
  form: boolean
}) {
  const op = useOperation()
  const prior = useRef<{ signature: string; key: string }>(undefined)
  return (
    <section>
      <h2>Repayment support</h2>
      {form ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const receipt = event.currentTarget
            const values = new FormData(receipt)
            const language = String(values.get("language"))
            const words = String(values.get("words"))
            const circumstance = String(values.get("circumstance"))
            const signature = JSON.stringify([language, words, circumstance])
            const key =
              prior.current?.signature === signature
                ? prior.current.key
                : crypto.randomUUID()
            prior.current = { signature, key }
            void op.run(async () => {
              const { data, error } = await workspaceClient().rpc(
                "file_support_request",
                {
                  p_case: caseId,
                  p_op: key,
                  p_language: language,
                  p_words: words,
                  p_circumstance: circumstance,
                },
              )
              if (error) throw error
              if (object(data).outcome !== "pending_review")
                throw Error(display(object(data).outcome))
              prior.current = undefined
              receipt.reset()
              return "Support request sent for human review."
            })
          }}
        >
          <label>
            Circumstance
            <select name="circumstance">
              <option value="income_timing">Income timing</option>
              <option value="income_loss">Income loss</option>
              <option value="unexpected_expense">Unexpected expense</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Original language
            <select name="language">
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="mr">मराठी</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            Describe your circumstances
            <textarea name="words" required maxLength={2000} rows={4} />
          </label>
          <button disabled={op.busy}>Request support</button>
        </form>
      ) : (
        <Link to={`/${member.role}/cases/${caseId}/support`}>
          Open repayment support
        </Link>
      )}
      {op.status}
      <Load
        key={op.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient().rpc("support_status", {
            p_case: caseId,
          })
          if (error) throw error
          return records(data)
        }}
      >
        {(items) =>
          items.length > 0 && (
            <ul>
              {items.map((item) => (
                <li key={String(item.id)}>
                  <strong>{display(item.state)}</strong>
                  {item.approved_option &&
                    " · " + display(item.approved_option)}
                  <p>{String(item.original_words)}</p>
                </li>
              ))}
            </ul>
          )
        }
      </Load>
    </section>
  )
}

export function SupportReview({ member }: { member: Membership }) {
  const op = useOperation()
  return (
    <>
      <h1>Support reviews</h1>
      {op.status}
      <Load
        key={op.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("hardship_requests")
            .select(
              "id,case_id,filed_by,original_words,language,circumstance,suggested_option,state",
            )
            .eq("org_id", member.org_id)
            .eq("state", "pending")
            .order("submitted_at")
            .limit(50)
          if (error) throw error
          return data
        }}
      >
        {(items) =>
          items.length ? (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  <Link to={`/${member.role}/cases/${item.case_id}`}>
                    Case {item.case_id}
                  </Link>
                  <p>
                    {display(item.circumstance)} · {display(item.language)}
                  </p>
                  <p>{item.original_words}</p>
                  <p>Proposed support {display(item.suggested_option)}</p>
                  {item.filed_by !== member.id &&
                    [true, false].map((approve) => (
                      <button
                        key={String(approve)}
                        disabled={op.busy}
                        onClick={() =>
                          void op.run(async () => {
                            const { data, error } = await workspaceClient().rpc(
                              "review_support_request",
                              { p_id: item.id, p_approve: approve },
                            )
                            if (error) throw error
                            return "Support · " + display(object(data).outcome)
                          })
                        }
                      >
                        {approve ? "Approve support" : "Decline support"}
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <p>No open support reviews.</p>
          )
        }
      </Load>
    </>
  )
}

export function MoodReview({ caseId }: { caseId: string }) {
  const op = useOperation()
  return (
    <section>
      <h2>Repayment mood review</h2>
      {op.status}
      <Load
        key={op.revision}
        fetchData={async () => {
          const [notes, mood] = await Promise.all([
            workspaceClient()
              .from("activities")
              .select("id,original_words,language")
              .eq("case_id", caseId)
              .eq("kind", "note")
              .order("observed_at", { ascending: false })
              .limit(20),
            workspaceClient().rpc("individual_mood", { p_case: caseId }),
          ])
          if (notes.error) throw notes.error
          if (mood.error) throw mood.error
          return { notes: notes.data, mood: object(mood.data) }
        }}
      >
        {({ notes, mood }) => (
          <>
            <p>Latest reviewed mood · {display(mood.label)}</p>
            {notes.length ? (
              <ul>
                {notes.map((note) => (
                  <li key={note.id}>
                    <p>
                      {note.original_words} · {note.language}
                    </p>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault()
                        const choice = String(
                          new FormData(event.currentTarget).get("label"),
                        )
                        void op.run(async () => {
                          const { error } = await workspaceClient().rpc(
                            "review_repayment_mood",
                            { p_activity: note.id, p_label: choice },
                          )
                          if (error) throw error
                          return "Repayment mood review recorded."
                        })
                      }}
                    >
                      <label>
                        Review label
                        <select name="label">
                          <option value="unknown">Unknown</option>
                          <option value="neutral">Neutral</option>
                          <option value="mixed">Mixed</option>
                          <option value="positive">Positive</option>
                          <option value="negative">Negative</option>
                        </select>
                      </label>
                      <button disabled={op.busy}>Save mood review</button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No accepted notes to review.</p>
            )}
          </>
        )}
      </Load>
    </section>
  )
}

export function RegionalMood({ member }: { member: Membership }) {
  return (
    <>
      <h1>Regional repayment mood</h1>
      <p>
        Human-reviewed notes from the last 30 days. Small samples are
        suppressed.
      </p>
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient().rpc("regional_mood", {
            p_org: member.org_id,
            p_days: 30,
          })
          if (error) throw error
          return records(data)
        }}
      >
        {(items) =>
          items.length ? (
            <ul>
              {items.map((item) => (
                <li key={String(item.state) + String(item.city)}>
                  <strong>
                    {String(item.state)} ·{" "}
                    {item.city ? String(item.city) : "State total"}
                  </strong>
                  <p>
                    {display(item.mood)}
                    {item.coverage_pct == null
                      ? ""
                      : ` · ${item.reviewed} of ${item.eligible} reviewed (${item.coverage_pct}%)`}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No eligible geography or reviewed notes in this scope.</p>
          )
        }
      </Load>
    </>
  )
}
