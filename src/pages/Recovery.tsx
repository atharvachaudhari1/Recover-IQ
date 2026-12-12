import { useState, type FormEvent } from "react"
import { Link } from "react-router"
import { Load, errorText, type Membership } from "@/components/Load"
import { workspaceClient } from "@/services/workspace"
import type { Database, Json } from "@/types/database"

type Ranked = Database["public"]["Views"]["ranked_cases"]["Row"]
type Policy = Database["public"]["Tables"]["policy_versions"]["Row"]

function object(value: Json | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {}
}

function describe(value: Json | undefined) {
  return String(value ?? "Unavailable").replaceAll("_", " ")
}

function useCommand() {
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  async function run(operation: () => Promise<string>) {
    setBusy(true)
    setFeedback("")
    setFailed(false)
    try {
      setFeedback(await operation())
      setRevision((value) => value + 1)
    } catch (error) {
      setFeedback(errorText(error))
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const status = feedback && (
    <p role={failed ? "alert" : "status"}>{feedback}</p>
  )
  return { busy, revision, run, status }
}

export function RankedQueue({ member }: { member: Membership }) {
  return (
    <Load
      fetchData={async () => {
        const { data, error } = await workspaceClient()
          .from("ranked_cases")
          .select("*")
          .eq("org_id", member.org_id)
          .eq("status", "open")
          .order("score", { ascending: false, nullsFirst: false })
          .order("dpd", { ascending: false, nullsFirst: false })
          .order("id")
        if (error) throw error
        return data
      }}
    >
      {(rows) => (
        <>
          <h1>Cases</h1>
          {rows.length ? (
            <ul>
              {rows.map((row) => (
                <li key={row.id}>
                  <Link to={`/${member.role}/cases/${row.id}`}>
                    Case {row.id}
                  </Link>
                  <p>
                    {row.dpd} days overdue ·{" "}
                    {row.score === null
                      ? "Awaiting assessment"
                      : `${row.score}/100 · ${row.band} risk · ${describe(row.lane)}`}
                  </p>
                  <p>
                    Opening amount {Number(row.opening_due_minor) / 100}{" "}
                    {row.currency}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No authorized cases.</p>
          )}
        </>
      )}
    </Load>
  )
}

export function CaseRecovery({
  member,
  caseId,
}: {
  member: Membership
  caseId: string
}) {
  const command = useCommand()
  const manager = member.role === "l1" || member.role === "l2"
  return (
    <>
      {command.status}
      <Load
        key={command.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("ranked_cases")
            .select("*")
            .eq("id", caseId)
            .maybeSingle()
          if (error) throw error
          return data
        }}
      >
        {(row) =>
          row && (
            <>
              <Assessment row={row} />
              {manager && (
                <Allocation
                  row={row}
                  override={member.role === "l1"}
                  command={command}
                />
              )}
              {(manager || member.role === "agent") && (
                <Firewall row={row} command={command} />
              )}
            </>
          )
        }
      </Load>
    </>
  )
}

function Assessment({ row }: { row: Ranked }) {
  return (
    <section>
      <h2>Risk assessment</h2>
      <p>Rule-based recovery priority</p>
      {row.score === null ? (
        <p>No currently effective assessment.</p>
      ) : (
        <p>
          {row.score}/100 · {row.band} risk · {describe(row.lane)} · Default
          classification{" "}
          {row.defaulted === null
            ? "awaiting evidence"
            : row.defaulted
              ? "threshold met"
              : "below threshold"}
        </p>
      )}
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("risk_scores")
            .select(
              "id,score,band,lane,default_reason,factors,policy_id,scored_at",
            )
            .eq("case_id", row.id!)
            .order("scored_at", { ascending: false })
            .order("id")
            .limit(20)
          if (error) throw error
          return data
        }}
      >
        {(history) =>
          history.length > 0 && (
            <ul>
              {history.map((item) => (
                <li key={item.id}>
                  <details open={item.id === row.assessment_id}>
                    <summary>
                      {item.score}/100 ·{" "}
                      {item.id === row.assessment_id ? "Current" : "Historical"}{" "}
                      · {new Date(item.scored_at).toLocaleString()}
                    </summary>
                    <p>
                      Policy {item.policy_id} · {describe(item.default_reason)}
                    </p>
                    <dl>
                      {Object.entries(object(item.factors)).map(
                        ([key, factor]) => {
                          const evidence = object(factor)
                          return (
                            <div key={key}>
                              <dt>{describe(key)}</dt>
                              <dd>
                                {describe(evidence.points)} points ·{" "}
                                {describe(evidence.evidence)} · Effect from
                                neutral {describe(evidence.delta)}
                              </dd>
                            </div>
                          )
                        },
                      )}
                    </dl>
                  </details>
                </li>
              ))}
            </ul>
          )
        }
      </Load>
    </section>
  )
}

type Command = ReturnType<typeof useCommand>
function Allocation({
  row,
  override,
  command,
}: {
  row: Ranked
  override: boolean
  command: Command
}) {
  function assign(agent?: string, reason?: string) {
    void command.run(async () => {
      const { data, error } = await workspaceClient().rpc("assign_case", {
        p_case: row.id!,
        p_version: row.case_version!,
        p_override: agent,
        p_reason: reason,
      })
      if (error) throw error
      return "Assignment · " + describe(object(data).outcome)
    })
  }
  return (
    <section>
      <h2>Agent allocation</h2>
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient().rpc(
            "allocation_candidates",
            { p_case: row.id! },
          )
          if (error) throw error
          return data
        }}
      >
        {(candidates) => (
          <>
            {candidates.length === 0 ? (
              <p>No qualified agents in the current scope.</p>
            ) : (
              <ol>
                {candidates.map((candidate) => (
                  <li key={candidate.agent_id}>
                    <strong>{candidate.alias}</strong> · Rank{" "}
                    {Number(candidate.ranking).toFixed(2)} · Workload{" "}
                    {candidate.workload}/{candidate.capacity} effort points
                    <p>
                      PIN, availability, skills and DPD/risk verified. Location{" "}
                      {describe(object(candidate.reasons).location)} ·
                      Performance{" "}
                      {describe(object(candidate.reasons).performance)}
                    </p>
                    <details>
                      <summary>Ranking factors</summary>
                      <dl>
                        {Object.entries(object(candidate.reasons))
                          .filter(([key]) => key.endsWith("_factor"))
                          .map(([key, value]) => (
                            <div key={key}>
                              <dt>{describe(key)}</dt>
                              <dd>{describe(value)}</dd>
                            </div>
                          ))}
                      </dl>
                    </details>
                  </li>
                ))}
              </ol>
            )}
            <button disabled={command.busy} onClick={() => assign()}>
              Assign recommended agent
            </button>
            {override && candidates.length > 0 && (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  const values = new FormData(event.currentTarget)
                  assign(
                    String(values.get("agent")),
                    String(values.get("reason")),
                  )
                }}
              >
                <label>
                  Override candidate
                  <select name="agent" required>
                    {candidates.map((candidate) => (
                      <option
                        key={candidate.agent_id}
                        value={candidate.agent_id}
                      >
                        {candidate.alias}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Override reason
                  <input name="reason" minLength={5} maxLength={240} required />
                </label>
                <button disabled={command.busy}>Assign with override</button>
              </form>
            )}
          </>
        )}
      </Load>
      <h3>Assignment history</h3>
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("assignments")
            .select(
              "id,agent_id,started_at,ended_at,reason,override_reason,effort",
            )
            .eq("case_id", row.id!)
            .order("started_at", { ascending: false })
          if (error) throw error
          return data
        }}
      >
        {(items) =>
          items.length ? (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  {item.ended_at ? "Ended" : "Active"} · {item.agent_id} ·{" "}
                  {item.effort} effort ·{" "}
                  {new Date(item.started_at).toLocaleString()} ·{" "}
                  {item.override_reason ?? describe(item.reason)}
                </li>
              ))}
            </ul>
          ) : (
            <p>No assignments recorded.</p>
          )
        }
      </Load>
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("work_items")
            .select("id,reason")
            .eq("case_id", row.id!)
            .is("resolved_at", null)
          if (error) throw error
          return data
        }}
      >
        {(items) =>
          items.length > 0 && (
            <p>
              Needs manager review ·{" "}
              {items.map((item) => describe(item.reason)).join(", ")}
            </p>
          )
        }
      </Load>
    </section>
  )
}

function Firewall({ row, command }: { row: Ranked; command: Command }) {
  const [operation, setOperation] = useState<{
    signature: string
    id: string
  }>()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const channel = String(form.get("channel"))
    const template = String(form.get("template"))
    const signature = JSON.stringify([
      row.id,
      row.case_version,
      channel,
      template,
    ])
    const key =
      operation?.signature === signature ? operation.id : crypto.randomUUID()
    setOperation({ signature, id: key })
    void command.run(async () => {
      const { data, error } = await workspaceClient().rpc(
        "request_recovery_action",
        {
          p_case: row.id!,
          p_version: row.case_version!,
          p_channel: channel,
          p_purpose: "repayment_reminder",
          p_template: template,
          p_operation: key,
        },
      )
      if (error) throw error
      const result = object(data)
      return `${describe(result.decision)} · ${describe(result.reason)}`
    })
  }
  return (
    <section>
      <h2>Compliance Firewall</h2>
      <p>Synthetic policy · simulated outreach</p>
      <form onSubmit={submit}>
        <label>
          Channel
          <select name="channel">
            <option value="sms">SMS</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="email">Email</option>
            <option value="call">Call</option>
            <option value="visit">Visit</option>
          </select>
        </label>
        <label>
          Template revision
          <input
            name="template"
            placeholder="demo-v1"
            pattern="demo-v[1-9][0-9]{0,5}"
            required
          />
        </label>
        <button disabled={command.busy}>Evaluate repayment reminder</button>
      </form>
      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("recovery_actions")
            .select(
              "id,decision,reason,channel,outbox_jobs(state,reason,transport,delivery_status)",
            )
            .eq("case_id", row.id!)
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
                  {item.channel} · {item.decision} · {describe(item.reason)}
                  {item.outbox_jobs && (
                    <span>
                      {" "}
                      · {item.outbox_jobs.state}{" "}
                      {item.outbox_jobs.transport &&
                        " · " + describe(item.outbox_jobs.transport)}
                      {item.outbox_jobs.delivery_status &&
                        " · " + describe(item.outbox_jobs.delivery_status)}
                      {item.outbox_jobs.reason &&
                        describe(item.outbox_jobs.reason)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>No decisions recorded.</p>
          )
        }
      </Load>
    </section>
  )
}

export function Policies({ member }: { member: Membership }) {
  const command = useCommand()
  return (
    <>
      <h1>Synthetic policies</h1>
      <p>Local demonstration settings require independent L1 approval.</p>
      {command.status}
      <Load
        key={command.revision}
        fetchData={async () => {
          const { data: scopes, error } = await workspaceClient()
            .from("membership_scopes")
            .select("branch_id,portfolio_id,branches(code),portfolios(code)")
            .eq("membership_id", member.id)
          if (error) throw error
          const policies = await workspaceClient()
            .from("policy_versions")
            .select("*")
            .eq("org_id", member.org_id)
            .order("created_at", { ascending: false })
          if (policies.error) throw policies.error
          return { scopes, policies: policies.data }
        }}
      >
        {({ scopes, policies }) =>
          scopes.length ? (
            scopes.map((scope) => {
              const versions = policies.filter(
                (policy) =>
                  policy.branch_id === scope.branch_id &&
                  policy.portfolio_id === scope.portfolio_id,
              )
              return (
                <section key={scope.branch_id + scope.portfolio_id}>
                  <h2>
                    {scope.branches?.code} / {scope.portfolios?.code}
                  </h2>
                  <PolicyProposal
                    command={command}
                    member={member}
                    branch={scope.branch_id}
                    portfolio={scope.portfolio_id}
                    active={versions.find((p) => p.state === "active")}
                  />
                  {versions.length ? (
                    <ul>
                      {versions.map((policy) => (
                        <li key={policy.id}>
                          <details>
                            <summary>
                              {policy.state} · {policy.id}
                            </summary>
                            <p>
                              Expires{" "}
                              {new Date(policy.expires_at).toLocaleString()}
                            </p>
                            <p>
                              Proposed by {policy.proposed_by}
                              {policy.approved_by &&
                                ` · Approved by ${policy.approved_by}`}
                            </p>
                            <pre>{JSON.stringify(policy.config, null, 2)}</pre>
                          </details>
                          {policy.state === "proposed" &&
                            policy.proposed_by !== member.id && (
                              <button
                                disabled={command.busy}
                                onClick={() =>
                                  void command.run(async () => {
                                    const { data, error } =
                                      await workspaceClient().rpc(
                                        "approve_policy",
                                        { p_id: policy.id },
                                      )
                                    if (error) throw error
                                    return (
                                      "Policy · " +
                                      describe(object(data).outcome)
                                    )
                                  })
                                }
                              >
                                Approve policy
                              </button>
                            )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No policies for this scope.</p>
                  )}
                </section>
              )
            })
          ) : (
            <p>No authorized policy scopes.</p>
          )
        }
      </Load>
    </>
  )
}

function PolicyProposal({
  command,
  member,
  branch,
  portfolio,
  active,
}: {
  command: Command
  member: Membership
  branch: string
  portfolio: string
  active?: Policy
}) {
  return (
    <details>
      <summary>Propose revision</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          void command.run(async () => {
            const config: Json = JSON.parse(String(form.get("config")))
            const expires = new Date(String(form.get("expires"))).toISOString()
            const { error } = await workspaceClient().rpc("propose_policy", {
              p_org: member.org_id,
              p_branch: branch,
              p_portfolio: portfolio,
              p_config: config,
              p_expires: expires,
            })
            if (error) throw error
            return "Policy proposed for independent approval."
          })
        }}
      >
        <label>
          Policy configuration JSON
          <textarea
            name="config"
            required
            rows={12}
            defaultValue={active ? JSON.stringify(active.config, null, 2) : ""}
          />
        </label>
        <label>
          Expires (local time)
          <input type="datetime-local" name="expires" required />
        </label>
        <button disabled={command.busy}>Submit policy proposal</button>
      </form>
    </details>
  )
}

export function Audit({ member }: { member: Membership }) {
  const command = useCommand()
  return (
    <>
      <h1>Audit trail</h1>
      <p>
        Local hash-chain verification · organization integrity and scoped event
        records
      </p>
      <button
        disabled={command.busy}
        onClick={() =>
          void command.run(async () => {
            const { data, error } = await workspaceClient().rpc(
              "verify_audit",
              {
                p_org: member.org_id,
              },
            )
            if (error) throw error
            const result = object(data)
            return result.valid === true
              ? `Chain valid · ${result.events} events`
              : `Chain verification failed · first invalid sequence ${describe(result.first_invalid_sequence)}`
          })
        }
      >
        Verify audit chain
      </button>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          void command.run(async () => {
            const { data, error } = await workspaceClient().rpc(
              "compare_audit_checkpoint",
              {
                p_org: member.org_id,
                p_seq: Number(values.get("sequence")),
                p_hash: String(values.get("hash")),
              },
            )
            if (error) throw error
            const result = object(data)
            return result.prefix_matches === true &&
              object(result.chain).valid === true
              ? "Checkpoint prefix matches the verified local chain."
              : "Checkpoint or local chain verification failed."
          })
        }}
      >
        <h2>Compare an externally verified checkpoint</h2>
        <label>
          Checkpoint sequence
          <input
            type="number"
            name="sequence"
            min="0"
            max="9007199254740991"
            step="1"
            required
          />
        </label>
        <label>
          Checkpoint SHA-256
          <input
            name="hash"
            pattern="[0-9a-f]{64}"
            minLength={64}
            maxLength={64}
            required
          />
        </label>
        <button disabled={command.busy}>Compare checkpoint prefix</button>
      </form>
      {command.status}
      <Load
        key={command.revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("audit_events")
            .select("*")
            .eq("org_id", member.org_id)
            .order("seq", { ascending: false })
            .limit(50)
          if (error) throw error
          return data
        }}
      >
        {(events) =>
          events.length ? (
            <ol>
              {events.map((event) => (
                <li key={event.seq}>
                  <details>
                    <summary>
                      {event.seq} · {describe(event.action)} ·{" "}
                      {describe(event.outcome)}
                    </summary>
                    <p>
                      {new Date(event.occurred_at).toLocaleString()} · actor{" "}
                      {event.actor_id ?? "System"} · policy{" "}
                      {event.policy_id ?? "Unavailable"}
                    </p>
                    <p>Previous {event.prev_hash}</p>
                    <p>SHA-256 {event.hash}</p>
                  </details>
                </li>
              ))}
            </ol>
          ) : (
            <p>No visible audit events.</p>
          )
        }
      </Load>
    </>
  )
}
