import { useEffect, useState, type FormEvent } from "react"
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router"
import { workspaceClient, workspaceMode } from "@/services/workspace"
import { useCaseRevision } from "@/hooks/useCaseRevision"
import { Intake } from "./Intake"
import { Audit, CaseRecovery, Policies, RankedQueue } from "./Recovery"
import { CostCapture, Operations, PaymentSection, Receipt } from "./Settlement"
import {
  Learning,
  MoodReview,
  RegionalMood,
  Strategies,
  Support,
  SupportReview,
} from "./Intelligence"
import {
  BorrowerRequests,
  FieldCapture,
  FieldHistory,
  ReviewQueue,
  SyncWorkspace,
} from "./Delivery"
import {
  cachedAgent,
  forgetField,
  replayField,
  setCachedAgent,
} from "@/offline/fieldDrafts"

import { Load, errorText, type Membership } from "@/components/Load"

const roleNames: Record<string, string> = {
  executive: "Executive",
  l1: "L1 Manager",
  l2: "L2 Manager",
  agent: "Recovery Agent",
  borrower: "Borrower",
}

function Login() {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    try {
      const { error } = await workspaceClient().auth.signInWithPassword({
        email: String(form.get("email")),
        password: String(form.get("password")),
      })
      if (error) throw error
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="workspace">
      <Link to="/">Recover-IQ</Link>
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>
          Email
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            type="password"
            name="password"
            autoComplete="current-password"
          />
        </label>
        <button disabled={busy}>Sign in</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  )
}

function Cases({
  member,
  view,
}: {
  member: Membership
  view?: "promise" | "dispute" | "notes" | "visit" | "payment" | "support"
}) {
  const { caseId } = useParams()
  useCaseRevision(caseId)
  if (!caseId && member.role !== "borrower")
    return <RankedQueue member={member} />
  return (
    <Load
      key={caseId || "list"}
      fetchData={async () => {
        let query = workspaceClient()
          .from("case_directory")
          .select("*")
          .eq("org_id", member.org_id)
          .order("created_at", { ascending: false })
        if (caseId) query = query.eq("id", caseId)
        const { data, error } = await query
        if (error) throw error
        return data
      }}
    >
      {(rows) => (
        <>
          <h1>{caseId ? "Case details" : "Cases"}</h1>
          {!rows.length && (
            <p>
              {caseId
                ? "Case unavailable for this account."
                : "No authorized cases."}
            </p>
          )}
          {rows.map((row) => (
            <article key={row.id}>
              <Link to={`/${member.role}/cases/${row.id}`}>Case {row.id}</Link>
              <p>
                {row.status} · {row.dpd}{" "}
                {row.status === "paid" ? "DPD at last intake" : "days overdue"}
              </p>
              <p>
                Opening amount {Number(row.opening_due_minor) / 100}{" "}
                {row.currency}
              </p>
              <p>
                {workspaceMode() === "external_sandbox"
                  ? "Verified test amount"
                  : "Verified simulation amount"}{" "}
                {Number(row.confirmed_net_minor) / 100} {row.currency} ·
                Remaining {Number(row.due_minor) / 100} {row.currency}
              </p>
            </article>
          ))}
          {caseId && rows.length > 0 && (
            <>
              <h2>Case history</h2>
              <Load
                fetchData={async () => {
                  const { data, error } = await workspaceClient()
                    .from("case_history")
                    .select("id,event_type,created_at,source_version")
                    .eq("case_id", caseId)
                    .eq("org_id", member.org_id)
                    .order("created_at")
                  if (error) throw error
                  return data
                }}
              >
                {(items) =>
                  items.length ? (
                    <ol>
                      {items.map((i) => (
                        <li key={i.id}>
                          {i.event_type} · source version {i.source_version} ·{" "}
                          {new Date(i.created_at).toLocaleString()}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p>No history yet.</p>
                  )
                }
              </Load>
            </>
          )}
          {caseId && rows.length > 0 && member.role !== "borrower" && (
            <CaseRecovery member={member} caseId={caseId} />
          )}
          {caseId &&
            rows[0] &&
            ["agent", "l1", "l2", "borrower"].includes(member.role) && (
              <PaymentSection
                member={member}
                caseId={caseId}
                due={rows[0].due_minor ?? 0}
                mode={view === "payment" ? "payment" : undefined}
              />
            )}
          {caseId && rows[0] && ["l1", "l2"].includes(member.role) && (
            <CostCapture caseId={caseId} />
          )}
          {caseId && rows[0] && member.role === "agent" && (
            <>
              <nav>
                <Link to={`/agent/cases/${caseId}/notes`}>
                  Call and note capture
                </Link>
                <Link to={`/agent/cases/${caseId}/visit`}>Visit check-in</Link>
              </nav>
              {(view === "visit" || view === "notes") && (
                <FieldCapture
                  key={view}
                  member={member}
                  caseId={caseId}
                  dpd={rows[0].dpd ?? 0}
                  initial={view === "visit" ? "visit" : "note"}
                />
              )}
            </>
          )}
          {caseId &&
            rows.length > 0 &&
            ["agent", "l1", "l2"].includes(member.role) && (
              <FieldHistory
                caseId={caseId}
                canReview={member.role === "l1" || member.role === "l2"}
              />
            )}
          {caseId &&
            rows.length > 0 &&
            ["agent", "l1", "l2", "borrower"].includes(member.role) && (
              <BorrowerRequests
                member={member}
                caseId={caseId}
                mode={
                  view === "promise" || view === "dispute" ? view : undefined
                }
              />
            )}
          {caseId &&
            rows.length > 0 &&
            ["agent", "l1", "l2", "borrower"].includes(member.role) && (
              <Support
                key={caseId + "support"}
                member={member}
                caseId={caseId}
                form={view === "support"}
              />
            )}
          {caseId && rows.length > 0 && ["l1", "l2"].includes(member.role) && (
            <MoodReview caseId={caseId} />
          )}
        </>
      )}
    </Load>
  )
}

function ReceiptRoute({ role }: { role: string }) {
  const { receiptId } = useParams()
  return receiptId ? <Receipt receiptId={receiptId} role={role} /> : null
}

function Authorized({ members }: { members: Membership[] }) {
  const [selected, select] = useState(
    () => sessionStorage.getItem("riq-member") ?? "",
  )
  const [error, setError] = useState("")
  const member = members.find((m) => m.id === selected) ?? members[0]
  const location = useLocation()
  useEffect(() => {
    const prior = cachedAgent()
    if (prior && (prior.id !== member?.id || member.role !== "agent"))
      void forgetField(prior).catch(() => {})
    if (member?.role !== "agent") return
    const sync = () => void replayField(member).catch(() => {})
    setCachedAgent(member)
    sync()
    window.addEventListener("online", sync)
    window.addEventListener("focus", sync)
    const interval = window.setInterval(sync, 15000)
    return () => {
      window.removeEventListener("online", sync)
      window.removeEventListener("focus", sync)
      window.clearInterval(interval)
    }
  }, [member])
  async function logout() {
    try {
      if (member?.role === "agent") await forgetField(member)
      const { error } = await workspaceClient().auth.signOut({ scope: "local" })
      if (error) throw error
    } catch (e) {
      setError(errorText(e))
    }
  }
  if (!member)
    return (
      <main className="workspace">
        <h1>Access unavailable</h1>
        <p>No active membership.</p>
        <button onClick={logout}>Sign out</button>
        {error}
      </main>
    )
  const base = "/" + member.role
  if (location.pathname === "/sign-in") return <Navigate replace to={base} />
  return (
    <main className="workspace">
      <header>
        <Link to="/">Recover-IQ</Link>
        <strong>{roleNames[member.role]}</strong>
        <button onClick={logout}>Sign out</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {members.length > 1 && (
        <label>
          Membership
          <select
            value={member.id}
            onChange={(e) => {
              sessionStorage.setItem("riq-member", e.target.value)
              select(e.target.value)
            }}
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {roleNames[m.role]} · {m.org_id}
              </option>
            ))}
          </select>
        </label>
      )}
      <nav>
        <Link to={base + "/cases"}>Cases</Link>
        {member.role === "l1" && (
          <>
            <Link to="/l1/intake">Case intake</Link>
            <Link to="/l1/policies">Policies</Link>
            <Link to="/l1/audit">Audit</Link>
            <Link to="/l1/strategies">Strategies</Link>
            <Link to="/l1/learning">Policy learning</Link>
          </>
        )}
        {(member.role === "l1" || member.role === "l2") && (
          <Link to={base + "/reviews"}>Review queue</Link>
        )}
        {member.role === "agent" && <Link to="/agent/sync">Field sync</Link>}
        {member.role === "agent" && (
          <Link to="/agent/progress">Field progress</Link>
        )}
        {["executive", "l1", "l2"].includes(member.role) && (
          <Link to={base + "/reports"}>Reports</Link>
        )}
        {["executive", "l1", "l2"].includes(member.role) && (
          <Link to={base + "/sentiment"}>Regional mood</Link>
        )}
        {["l1", "l2"].includes(member.role) && (
          <Link to={base + "/support"}>Support reviews</Link>
        )}
      </nav>
      <Routes key={member.id}>
        <Route path={base} element={<Cases member={member} />} />
        <Route path={base + "/cases"} element={<Cases member={member} />} />
        <Route
          path={base + "/cases/:caseId"}
          element={<Cases member={member} />}
        />
        {["agent", "l1", "l2", "borrower"].includes(member.role) && (
          <>
            <Route
              path={base + "/cases/:caseId/promises"}
              element={<Cases member={member} view="promise" />}
            />
            <Route
              path={base + "/cases/:caseId/disputes"}
              element={<Cases member={member} view="dispute" />}
            />
            <Route
              path={base + "/cases/:caseId/pay"}
              element={<Cases member={member} view="payment" />}
            />
            <Route
              path={base + "/receipts/:receiptId"}
              element={<ReceiptRoute role={member.role} />}
            />
            <Route
              path={base + "/cases/:caseId/support"}
              element={<Cases member={member} view="support" />}
            />
          </>
        )}
        {(member.role === "l1" || member.role === "l2") && (
          <Route
            path={base + "/reviews"}
            element={<ReviewQueue member={member} />}
          />
        )}
        {member.role === "agent" && (
          <>
            <Route
              path="/agent/progress"
              element={<Operations member={member} />}
            />
            <Route
              path="/agent/sync"
              element={<SyncWorkspace member={member} />}
            />
            <Route
              path="/agent/cases/:caseId/notes"
              element={<Cases member={member} view="notes" />}
            />
            <Route
              path="/agent/cases/:caseId/visit"
              element={<Cases member={member} view="visit" />}
            />
          </>
        )}
        {["executive", "l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/reports"}
            element={<Operations member={member} />}
          />
        )}
        {member.role === "l1" && (
          <Route path="/l1/intake" element={<Intake member={member} />} />
        )}
        {member.role === "l1" && (
          <>
            <Route path="/l1/policies" element={<Policies member={member} />} />
            <Route path="/l1/audit" element={<Audit member={member} />} />
            <Route
              path="/l1/strategies"
              element={<Strategies member={member} />}
            />
            <Route path="/l1/learning" element={<Learning member={member} />} />
          </>
        )}
        {["executive", "l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/sentiment"}
            element={<RegionalMood member={member} />}
          />
        )}
        {["l1", "l2"].includes(member.role) && (
          <Route
            path={base + "/support"}
            element={<SupportReview member={member} />}
          />
        )}
        <Route
          path="*"
          element={
            <p role="alert">
              Page unavailable for this membership.{" "}
              <Link to={base}>Open cases</Link>
            </p>
          }
        />
      </Routes>
    </main>
  )
}

export function Workspace() {
  const [subject, setSubject] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState("")
  const [online, setOnline] = useState(() => navigator.onLine)
  const location = useLocation()
  useEffect(() => {
    const changed = () => setOnline(navigator.onLine)
    window.addEventListener("online", changed)
    window.addEventListener("offline", changed)
    return () => {
      window.removeEventListener("online", changed)
      window.removeEventListener("offline", changed)
    }
  }, [])
  useEffect(() => {
    try {
      const { data } = workspaceClient().auth.onAuthStateChange(
        (event, session) => {
          if (event === "SIGNED_OUT")
            void forgetField(cachedAgent()).catch(() => {})
          setSubject(session?.user.id ?? null)
        },
      )
      return () => data.subscription.unsubscribe()
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  const offlineAgent = !online && cachedAgent()
  if (offlineAgent && /^\/agent(?:\/|$)/.test(location.pathname))
    return (
      <main className="workspace">
        <Link to="/">Recover-IQ</Link>
        <SyncWorkspace member={offlineAgent} />
      </main>
    )
  if (error)
    return (
      <main className="workspace">
        <h1>Workspace unavailable</h1>
        <p role="alert">{error}</p>
      </main>
    )
  if (subject === undefined)
    return <main className="workspace">Restoring session…</main>
  if (!subject)
    return location.pathname === "/sign-in" ? (
      <Login />
    ) : (
      <Navigate replace to="/sign-in" />
    )
  return (
    <Load
      key={subject + location.pathname}
      fetchData={async () => {
        const { data, error } = await workspaceClient()
          .from("memberships")
          .select("id,org_id,role")
          .eq("user_id", subject)
          .eq("active", true)
          .order("id")
        if (error) throw error
        return data
      }}
    >
      {(members) => <Authorized members={members} />}
    </Load>
  )
}
