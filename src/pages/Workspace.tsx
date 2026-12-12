import { useEffect, useState, type FormEvent } from "react"
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router"
import { localClient } from "@/services/local"
import { Intake } from "./Intake"
import { Audit, CaseRecovery, Policies, RankedQueue } from "./Recovery"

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
      const { error } = await localClient().auth.signInWithPassword({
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

function Cases({ member }: { member: Membership }) {
  const { caseId } = useParams()
  if (!caseId && member.role !== "borrower")
    return <RankedQueue member={member} />
  return (
    <Load
      key={caseId || "list"}
      fetchData={async () => {
        let query = localClient()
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
                {row.status} · {row.dpd} days overdue
              </p>
              <p>
                Opening amount {Number(row.opening_due_minor) / 100}{" "}
                {row.currency}
              </p>
            </article>
          ))}
          {caseId && rows.length > 0 && (
            <>
              <h2>Case history</h2>
              <Load
                fetchData={async () => {
                  const { data, error } = await localClient()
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
        </>
      )}
    </Load>
  )
}

function Authorized({ members }: { members: Membership[] }) {
  const [selected, select] = useState(
    () => sessionStorage.getItem("riq-member") ?? "",
  )
  const [error, setError] = useState("")
  const member = members.find((m) => m.id === selected) ?? members[0]
  const location = useLocation()
  async function logout() {
    try {
      const { error } = await localClient().auth.signOut({ scope: "local" })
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
          </>
        )}
      </nav>
      <Routes key={member.id}>
        <Route path={base} element={<Cases member={member} />} />
        <Route path={base + "/cases"} element={<Cases member={member} />} />
        <Route
          path={base + "/cases/:caseId"}
          element={<Cases member={member} />}
        />
        {member.role === "l1" && (
          <Route path="/l1/intake" element={<Intake member={member} />} />
        )}
        {member.role === "l1" && (
          <>
            <Route path="/l1/policies" element={<Policies member={member} />} />
            <Route path="/l1/audit" element={<Audit member={member} />} />
          </>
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
  const location = useLocation()
  useEffect(() => {
    try {
      const { data } = localClient().auth.onAuthStateChange((_event, session) =>
        setSubject(session?.user.id ?? null),
      )
      return () => data.subscription.unsubscribe()
    } catch (e) {
      setError(errorText(e))
    }
  }, [])
  if (error)
    return (
      <main className="workspace">
        <h1>Local workspace unavailable</h1>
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
        const { data, error } = await localClient()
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
