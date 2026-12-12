import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link } from "react-router"
import { Load, errorText, type Membership } from "@/components/Load"
import { workspaceClient, workspaceMode } from "@/services/workspace"
import {
  createTestCheckout,
  openTestCheckout,
  type CheckoutKind,
  type TestCheckout,
} from "@/services/testCheckout"
import type { Json } from "@/types/database"

function object(value: Json | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {}
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
})

function rupees(minor: Json | undefined) {
  if (typeof minor === "number" && Number.isFinite(minor)) {
    // The report's average cost can contain a fraction of a paise.
    if (!Number.isInteger(minor)) return inr.format(minor / 100)
    if (!Number.isSafeInteger(minor)) return "Unavailable"
    minor = String(minor)
  }
  if (typeof minor !== "string" || !/^-?\d+$/.test(minor)) return "Unavailable"
  // Portfolio totals arrive as decimal text so they need not fit in a JS number.
  const amount = BigInt(minor)
  const whole = amount / 100n
  const remainder = amount % 100n
  const fraction = (remainder < 0n ? -remainder : remainder)
    .toString()
    .padStart(2, "0")
  const signedWhole = whole === 0n && amount < 0n ? -0 : whole
  return inr
    .formatToParts(signedWhole)
    .map((part) => (part.type === "fraction" ? fraction : part.value))
    .join("")
}

export function PaymentSection({
  member,
  caseId,
  due,
  mode,
}: {
  member: Membership
  caseId: string
  due: number
  mode?: "payment"
}) {
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [refresh, update] = useState(0)
  const [checkout, setCheckout] = useState<TestCheckout>()
  const external = workspaceMode() === "external_sandbox"
  const pending = useRef<{ key: string; input: string }>(undefined)
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setFeedback("")
    setError("")
    const values = new FormData(event.currentTarget)
    const amount = String(values.get("amount"))
    const kind: CheckoutKind = values.get("kind") === "link" ? "link" : "order"
    const input = JSON.stringify([amount, kind])
    const key =
      pending.current?.input === input
        ? pending.current.key
        : crypto.randomUUID()
    pending.current = { key, input }
    try {
      if (external) {
        setCheckout(await createTestCheckout(caseId, key, Number(amount), kind))
        setFeedback(
          "Test checkout ready. Verified payment will appear here after settlement.",
        )
        update((n) => n + 1)
        return
      }
      const { data, error } = await workspaceClient().rpc(
        "create_payment_intent",
        {
          p_case: caseId,
          p_operation: key,
          p_amount: Number(amount),
        },
      )
      if (error) throw error
      const row = object(data)
      if (row.outcome !== "created")
        throw Error(String(row.outcome).replaceAll("_", " "))
      pending.current = undefined
      setFeedback("Simulation intent created.")
      update((n) => n + 1)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h2>Payments and receipts</h2>
      <p>
        {external
          ? "Razorpay Test Mode"
          : workspaceMode() === "local"
            ? "Local payment simulation"
            : "Hosted payment simulation"}
      </p>
      {mode === "payment" && due > 0 ? (
        <form onSubmit={create}>
          <label>
            Payment amount in paise
            <input
              name="amount"
              type="number"
              min={external ? "100" : "1"}
              max={due}
              step="1"
              defaultValue={due}
              required
            />
          </label>
          {external && (
            <label>
              Test payment method
              <select name="kind">
                <option value="order">Razorpay checkout</option>
                <option value="link">Hosted payment link</option>
              </select>
            </label>
          )}
          <button disabled={busy || (external && due < 100)}>
            {external ? "Create test checkout" : "Create simulation intent"}
          </button>
        </form>
      ) : (
        due > 0 && (
          <Link to={`/${member.role}/cases/${caseId}/pay`}>
            {external ? "Open test payment" : "Open payment simulator"}
          </Link>
        )
      )}
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
      {checkout &&
        due >= checkout.amount_minor &&
        (checkout.checkout_url ? (
          <a href={checkout.checkout_url} rel="noreferrer" target="_blank">
            Open hosted test payment link
          </a>
        ) : (
          <button
            onClick={async () => {
              setBusy(true)
              setError("")
              try {
                await openTestCheckout(checkout, () => {
                  setCheckout(undefined)
                  setFeedback("Checkout finished. Awaiting verified payment.")
                  update((n) => n + 1)
                })
              } catch (error) {
                setError(errorText(error))
              } finally {
                setBusy(false)
              }
            }}
            disabled={busy}
          >
            Open Razorpay Test Mode checkout
          </button>
        ))}
      <Load
        key={refresh}
        fetchData={async () => {
          const [intents, receipts] = await Promise.all([
            workspaceClient()
              .from("payment_intents")
              .select("id,amount_minor,state,expires_at,mode")
              .eq("case_id", caseId)
              .order("created_at", { ascending: false })
              .limit(20),
            workspaceClient()
              .from("receipts")
              .select("id,amount_minor,issued_at")
              .eq("case_id", caseId)
              .order("issued_at", { ascending: false })
              .limit(20),
          ])
          if (intents.error) throw intents.error
          if (receipts.error) throw receipts.error
          return { intents: intents.data, receipts: receipts.data }
        }}
      >
        {({ intents, receipts }) => (
          <>
            {intents.length > 0 && (
              <ul>
                {intents.map((item) => (
                  <li key={item.id}>
                    {rupees(item.amount_minor)} ·{" "}
                    {item.state === "pending" &&
                    Date.parse(item.expires_at) <= Date.now()
                      ? "expired"
                      : item.state}
                    {item.mode === "local_simulation" &&
                      item.state === "pending" &&
                      mode === "payment" && (
                        <p>
                          Simulator intent <code>{item.id}</code>
                        </p>
                      )}
                  </li>
                ))}
              </ul>
            )}
            {receipts.length > 0 ? (
              <ol>
                {receipts.map((item) => (
                  <li key={item.id}>
                    <Link to={`/${member.role}/receipts/${item.id}`}>
                      {item.amount_minor < 0
                        ? "Refund receipt"
                        : "Payment receipt"}{" "}
                      · {rupees(item.amount_minor)}
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                {external
                  ? "No verified test receipts."
                  : "No verified simulation receipts."}
              </p>
            )}
          </>
        )}
      </Load>
    </section>
  )
}

export function Receipt({
  receiptId,
  role,
}: {
  receiptId: string
  role: string
}) {
  return (
    <Load
      fetchData={async () => {
        const { data, error } = await workspaceClient()
          .from("receipts")
          .select("id,case_id,amount_minor,mode,issued_at")
          .eq("id", receiptId)
          .maybeSingle()
        if (error) throw error
        return data
      }}
    >
      {(item) =>
        item ? (
          <>
            <Link to={`/${role}/cases/${item.case_id}`}>Back to case</Link>
            <h1>
              {item.amount_minor < 0 ? "Refund receipt" : "Payment receipt"}
            </h1>
            <p>
              {item.mode === "razorpay_test"
                ? "Verified Razorpay Test Mode"
                : workspaceMode() === "local"
                  ? "Verified local simulation"
                  : "Verified hosted simulation"}
            </p>
            <dl>
              <dt>Receipt</dt>
              <dd>{item.id}</dd>
              <dt>Case</dt>
              <dd>{item.case_id}</dd>
              <dt>Posted amount</dt>
              <dd>{rupees(item.amount_minor)}</dd>
              <dt>Issued</dt>
              <dd>{new Date(item.issued_at).toLocaleString()}</dd>
            </dl>
            <button onClick={() => window.print()}>Print receipt</button>
          </>
        ) : (
          <p role="alert">Receipt unavailable for this membership.</p>
        )
      }
    </Load>
  )
}

export function CostCapture({ caseId }: { caseId: string }) {
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [revision, refresh] = useState(0)
  const operation = useRef<{ signature: string; key: string }>(undefined)
  return (
    <section>
      <h2>Recorded simulation costs</h2>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          const form = event.currentTarget
          const values = new FormData(form)
          const category = String(values.get("category"))
          const amount = Number(values.get("amount"))
          const signature = JSON.stringify([category, amount])
          const key =
            operation.current?.signature === signature
              ? operation.current.key
              : crypto.randomUUID()
          operation.current = { signature, key }
          setBusy(true)
          setFeedback("")
          setError("")
          try {
            const { data, error } = await workspaceClient().rpc(
              "record_sandbox_cost",
              {
                p_case: caseId,
                p_operation: key,
                p_category: category,
                p_amount: amount,
              },
            )
            if (error) throw error
            const result = object(data)
            if (result.outcome !== "recorded")
              throw Error(String(result.outcome).replaceAll("_", " "))
            operation.current = undefined
            setFeedback("Cost recorded in simulation.")
            form.reset()
            refresh((n) => n + 1)
          } catch (e) {
            setError(errorText(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Cost category
          <select name="category">
            <option value="field_travel">Field travel</option>
            <option value="staff_time">Staff time</option>
            <option value="administration">Administration</option>
          </select>
        </label>
        <label>
          Cost in paise
          <input
            name="amount"
            type="number"
            min="1"
            max="999999999999999"
            step="1"
            required
          />
        </label>
        <button disabled={busy}>Record simulation cost</button>
      </form>
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
      <Load
        key={revision}
        fetchData={async () => {
          const { data, error } = await workspaceClient()
            .from("cost_entries")
            .select("id,amount_minor,category")
            .eq("case_id", caseId)
            .order("recorded_at", { ascending: false })
            .limit(20)
          if (error) throw error
          return data
        }}
      >
        {(items) =>
          items.length > 0 && (
            <ul>
              {items.map((item) => (
                <li key={item.id}>
                  {item.category.replaceAll("_", " ")} ·{" "}
                  {rupees(item.amount_minor)}
                </li>
              ))}
            </ul>
          )
        }
      </Load>
    </section>
  )
}

export function Operations({ member }: { member: Membership }) {
  const [scope, setScope] = useState("")
  const [revision, refresh] = useState(0)
  const reports = member.role !== "agent"
  useEffect(() => {
    const client = workspaceClient()
    const invalidate = () => refresh((value) => value + 1)
    const channel = client
      .channel("operations-" + member.org_id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "case_updates",
          filter: "org_id=eq." + member.org_id,
        },
        invalidate,
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") invalidate()
      })
    const timer = window.setInterval(invalidate, 15000)
    return () => {
      window.clearInterval(timer)
      void client.removeChannel(channel)
    }
  }, [member.org_id])
  return (
    <>
      <h1>{reports ? "Recovery operations" : "Field progress"}</h1>
      <p>
        {workspaceMode() === "external_sandbox"
          ? "Razorpay Test Mode and synthetic operations."
          : "Local simulation · results from recorded operations."}
      </p>
      <button onClick={() => refresh((n) => n + 1)}>Refresh reports</button>
      {reports && (
        <>
          <Load
            fetchData={async () => {
              const { data, error } = await workspaceClient()
                .from("membership_scopes")
                .select(
                  "branch_id,portfolio_id,branches(code),portfolios(code)",
                )
                .eq("membership_id", member.id)
              if (error) throw error
              return data
            }}
          >
            {(scopes) => (
              <label>
                Report scope
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
                  <option value="">All granted scopes</option>
                  {scopes.map((pair) => (
                    <option
                      key={pair.branch_id + pair.portfolio_id}
                      value={pair.branch_id + "/" + pair.portfolio_id}
                    >
                      {pair.branches?.code} / {pair.portfolios?.code}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </Load>
          <Load
            key={scope + revision}
            fetchData={async () => {
              const [branch, portfolio] = scope ? scope.split("/") : []
              const { data, error } = await workspaceClient().rpc(
                "operations_summary",
                {
                  p_org: member.org_id,
                  p_branch: branch,
                  p_portfolio: portfolio,
                },
              )
              if (error) throw error
              return object(data)
            }}
          >
            {(summary) => (
              <section>
                <h2>Collection and cost</h2>
                <dl>
                  <div>
                    <dt>Cases with full settlement</dt>
                    <dd>
                      {String(summary.paid_cases)} of {String(summary.cases)}
                    </dd>
                  </div>
                  <div>
                    <dt>Amount collected</dt>
                    <dd>
                      {rupees(summary.collected_minor)} of{" "}
                      {rupees(summary.opening_minor)}
                    </dd>
                  </div>
                  <div>
                    <dt>Collection rate</dt>
                    <dd>
                      {summary.collection_pct === null
                        ? "Unavailable"
                        : String(summary.collection_pct) + "%"}
                    </dd>
                  </div>
                  <div>
                    <dt>Remaining balance</dt>
                    <dd>{rupees(summary.outstanding_minor)}</dd>
                  </div>
                  <div>
                    <dt>Recorded costs</dt>
                    <dd>
                      {rupees(summary.cost_minor)} across{" "}
                      {String(summary.cost_entries)} entries
                    </dd>
                  </div>
                  <div>
                    <dt>Recorded cost per recovered case</dt>
                    <dd>{rupees(summary.cost_per_recovered_minor)}</dd>
                  </div>
                </dl>
                <h2>Open case ageing</h2>
                <ul>
                  {Object.entries(object(summary.ageing)).map(
                    ([key, value]) => (
                      <li key={key}>
                        {{
                          under30: "Under 30 days",
                          dpd30to59: "30 to 59 days",
                          dpd60to89: "60 to 89 days",
                          atLeast90: "90 days or more",
                        }[key] ?? key}{" "}
                        · {String(value)} cases
                      </li>
                    ),
                  )}
                </ul>
                <h2>Accepted field activity</h2>
                <p>
                  {String(summary.visits)} visits · {String(summary.calls)}{" "}
                  calls · {String(summary.notes)} notes
                </p>
              </section>
            )}
          </Load>
        </>
      )}
      <section>
        <h2>{reports ? "Agent activity rankings" : "My activities"}</h2>
        <Load
          key={revision}
          fetchData={async () => {
            const { data, error } = await workspaceClient().rpc(
              "field_performance",
              { p_org: member.org_id },
            )
            if (error) throw error
            return data
          }}
        >
          {(items) =>
            items.length > 0 ? (
              <ul>
                {items.map((item) => (
                  <li key={item.agent_id}>
                    {item.rank !== null && `Rank ${item.rank} · `}
                    {item.alias} · {item.visits} visits · {item.calls} calls ·{" "}
                    {item.notes} notes · {item.active_assignments} active cases
                  </li>
                ))}
              </ul>
            ) : (
              <p>No accepted activity or workload in this scope.</p>
            )
          }
        </Load>
      </section>
    </>
  )
}
