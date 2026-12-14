import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  Activity,
  Award,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  IndianRupee,
  Printer,
  Receipt as ReceiptIcon,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Load, errorText, type Membership } from "@/components/Load"
import { CurrencyInput } from "@/components/common/CurrencyInput"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, StatusNotice } from "@/components/common/StateFeedback"
import { ChartCard } from "@/components/data/ChartCard"
import { KpiCard } from "@/components/data/KpiCard"
import { ModeBadge, StatusPill } from "@/components/data/StatusBadge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { workspaceClient, workspaceMode } from "@/services/workspace"
import {
  createTestCheckout,
  openTestCheckout,
  type CheckoutKind,
  type TestCheckout,
} from "@/services/testCheckout"
import {
  formatDateTime,
  formatINR,
  formatLabel,
  jsonObject,
  minorToRupeeString,
  paiseFromRupees,
} from "@/utils/format"

export const rupees = formatINR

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
    const rawRupees = String(values.get("amount") ?? "")
    const amountMinor = paiseFromRupees(rawRupees)
    if (
      amountMinor === null ||
      amountMinor < (external ? 100 : 1) ||
      amountMinor > due
    ) {
      setError(
        `Enter a valid INR amount between ₹${minorToRupeeString(external ? 100 : 1, true)} and ₹${minorToRupeeString(due, true)}.`,
      )
      setBusy(false)
      return
    }
    const kind: CheckoutKind = values.get("kind") === "link" ? "link" : "order"
    const input = JSON.stringify([amountMinor, kind])
    const key =
      pending.current?.input === input
        ? pending.current.key
        : crypto.randomUUID()
    pending.current = { key, input }
    try {
      if (external) {
        setCheckout(await createTestCheckout(caseId, key, amountMinor, kind))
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
          p_amount: amountMinor,
        },
      )
      if (error) throw error
      const row = jsonObject(data)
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
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <CreditCard className="size-4 text-primary" aria-hidden="true" />
              <span>Payments and receipts</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              {external
                ? "Razorpay Test Mode — settled only upon signed gateway confirmation"
                : workspaceMode() === "local"
                  ? "Local payment simulation — requires signed ledger verification"
                  : "Hosted payment simulation — synthetic ledger only"}
            </CardDescription>
          </div>
          <ModeBadge mode={workspaceMode()} />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {mode === "payment" && due > 0 ? (
          <form
            onSubmit={create}
            className="space-y-4 rounded-lg border border-border bg-secondary/30 p-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="payment-amount-inr">
                Payment amount (INR ₹)
              </Label>
              <CurrencyInput
                id="payment-amount-inr"
                name="amount"
                defaultMinor={due}
                minMinor={external ? 100 : 1}
                maxMinor={due}
                required
                disabled={busy}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                Maximum payable remaining balance: {rupees(due)}
              </p>
            </div>

            {external && (
              <div className="space-y-1.5">
                <Label htmlFor="payment-method-kind">Test payment method</Label>
                <NativeSelect id="payment-method-kind" name="kind">
                  <option value="order">Razorpay checkout</option>
                  <option value="link">Hosted payment link</option>
                </NativeSelect>
              </div>
            )}

            <Button
              type="submit"
              disabled={busy || (external && due < 100)}
              className="w-full sm:w-auto"
            >
              {external ? "Create test checkout" : "Create simulation intent"}
            </Button>
          </form>
        ) : (
          due > 0 && (
            <Button asChild variant="default" size="sm">
              <Link to={`/${member.role}/cases/${caseId}/pay`}>
                <IndianRupee className="mr-1.5 size-3.5" aria-hidden="true" />
                {external ? "Open test payment" : "Open payment simulator"}
              </Link>
            </Button>
          )
        )}

        <StatusNotice message={feedback} variant="info" />
        <StatusNotice message={error} variant="error" />

        {checkout &&
          due >= checkout.amount_minor &&
          (checkout.checkout_url ? (
            <Button asChild variant="outline">
              <a href={checkout.checkout_url} rel="noreferrer" target="_blank">
                Open hosted test payment link
                <ExternalLink className="ml-1.5 size-3.5" aria-hidden="true" />
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={async () => {
                setBusy(true)
                setError("")
                try {
                  await openTestCheckout(checkout, () => {
                    setCheckout(undefined)
                    setFeedback("Checkout finished. Awaiting verified payment.")
                    update((n) => n + 1)
                  })
                } catch (err) {
                  setError(errorText(err))
                } finally {
                  setBusy(false)
                }
              }}
              disabled={busy}
            >
              Open Razorpay Test Mode checkout
            </Button>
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
            <div className="space-y-4">
              {intents.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Payment Intents
                  </h3>
                  <ul className="space-y-2">
                    {intents.map((item) => {
                      const stateLabel =
                        item.state === "pending" &&
                        Date.parse(item.expires_at) <= Date.now()
                          ? "expired"
                          : item.state
                      return (
                        <li
                          key={item.id}
                          className="rounded-md border border-border bg-card p-3 text-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-foreground tabular-nums">
                              {rupees(item.amount_minor)}
                            </span>
                            <StatusPill
                              tone={
                                stateLabel === "captured"
                                  ? "success"
                                  : stateLabel === "pending"
                                    ? "warning"
                                    : "neutral"
                              }
                            >
                              {formatLabel(stateLabel)}
                            </StatusPill>
                          </div>
                          {item.mode === "local_simulation" &&
                            item.state === "pending" &&
                            mode === "payment" && (
                              <p className="mt-1.5 text-xs text-muted-foreground">
                                Simulator intent{" "}
                                <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                                  {item.id}
                                </code>
                              </p>
                            )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Verified Receipts
                </h3>
                {receipts.length > 0 ? (
                  <ol className="space-y-2">
                    {receipts.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/${member.role}/receipts/${item.id}`}
                          className="flex items-center justify-between gap-3 rounded-md border border-border bg-card p-3 transition-colors hover:bg-accent/40"
                        >
                          <span className="flex items-center gap-2 text-sm font-medium text-primary">
                            <ReceiptIcon
                              className="size-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {item.amount_minor < 0
                                ? "Refund receipt"
                                : "Payment receipt"}{" "}
                              · {rupees(item.amount_minor)}
                            </span>
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatDateTime(item.issued_at)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    {external
                      ? "No verified test receipts."
                      : "No verified simulation receipts."}
                  </p>
                )}
              </div>
            </div>
          )}
        </Load>
      </CardContent>
    </Card>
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
          <div className="mx-auto max-w-2xl space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <Button asChild variant="outline" size="sm">
                <Link to={`/${role}/cases/${item.case_id}`}>Back to case</Link>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
                Print receipt
              </Button>
            </div>

            <Card className="print-only-card overflow-hidden border-border pt-0 shadow-sm">
              <div className="receipt-heading border-b border-border bg-navy px-6 py-5 text-navy-foreground">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                      Recover-IQ settlement ledger
                    </p>
                    <h1 className="mt-1 text-xl font-bold text-white">
                      {item.amount_minor < 0
                        ? "Refund receipt"
                        : "Payment receipt"}
                    </h1>
                  </div>
                  <StatusPill
                    tone={item.amount_minor < 0 ? "warning" : "success"}
                    className="bg-white/95"
                  >
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    {item.mode === "razorpay_test"
                      ? "Verified Razorpay Test Mode"
                      : workspaceMode() === "local"
                        ? "Verified local simulation"
                        : "Verified hosted simulation"}
                  </StatusPill>
                </div>
              </div>

              <CardContent className="space-y-6 p-6">
                <div className="rounded-lg border border-border bg-secondary/40 p-4 text-center">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Posted Amount
                  </p>
                  <p className="mt-1 text-3xl font-bold text-navy tabular-nums">
                    {rupees(item.amount_minor)}
                  </p>
                </div>

                <dl className="divide-y divide-border rounded-lg border border-border text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <dt className="font-medium text-muted-foreground">
                      Receipt Reference
                    </dt>
                    <dd className="flex items-center gap-2 font-mono text-xs text-foreground">
                      <RefChip id={item.id} prefix="RCPT" />
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <dt className="font-medium text-muted-foreground">
                      Receipt UUID
                    </dt>
                    <dd className="font-mono text-xs text-muted-foreground">
                      {item.id}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <dt className="font-medium text-muted-foreground">
                      Case Reference
                    </dt>
                    <dd>
                      <RefChip id={item.case_id} prefix="CASE" />
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <dt className="font-medium text-muted-foreground">
                      Issued Timestamp
                    </dt>
                    <dd className="font-medium text-foreground">
                      {new Date(item.issued_at).toLocaleString("en-IN")}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs leading-relaxed text-muted-foreground">
                  This digital receipt is backed by an append-only verified
                  payment posting and hash-chained audit record. Simulated and
                  test-mode receipts carry no real-money settlement value.
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card className="mx-auto max-w-lg">
            <CardContent className="space-y-2 p-6">
              <h1 className="text-lg font-semibold text-navy">Receipt unavailable</h1>
              <p role="alert" className="text-sm font-medium text-destructive">
                Receipt unavailable for this membership.
              </p>
            </CardContent>
          </Card>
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
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">
          Recorded simulation costs
        </CardTitle>
        <CardDescription className="text-xs">
          Attribute operational costs to this case for cost-per-recovery
          reporting.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            const form = event.currentTarget
            const values = new FormData(form)
            const category = String(values.get("category"))
            const amount = paiseFromRupees(String(values.get("amount") ?? ""))
            if (amount === null || amount < 1) {
              setError("Enter a valid INR cost amount (e.g. 99.00).")
              return
            }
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
              const result = jsonObject(data)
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
          className="grid gap-3 rounded-lg border border-border bg-secondary/30 p-4 sm:grid-cols-3 sm:items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="cost-category">Cost category</Label>
            <NativeSelect id="cost-category" name="category">
              <option value="field_travel">Field travel</option>
              <option value="staff_time">Staff time</option>
              <option value="administration">Administration</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cost-amount-inr">Cost amount (INR ₹)</Label>
            <CurrencyInput
              key={revision}
              id="cost-amount-inr"
              name="amount"
              minMinor={1}
              required
              disabled={busy}
            />
          </div>
          <Button type="submit" disabled={busy}>
            Record simulation cost
          </Button>
        </form>

        <StatusNotice message={feedback} variant="info" />
        <StatusNotice message={error} variant="error" />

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
            items.length > 0 ? (
              <ul className="divide-y divide-border rounded-md border border-border">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 text-sm"
                  >
                    <span className="capitalize text-foreground">
                      {item.category.replaceAll("_", " ")}
                    </span>
                    <span className="font-semibold text-navy tabular-nums">
                      {rupees(item.amount_minor)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                No attributable costs recorded on this case.
              </p>
            )
          }
        </Load>
      </CardContent>
    </Card>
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

  const ACTIVITY_COLORS = ["#1D4ED8", "#0F2744", "#0D9488"]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            {reports ? "Recovery operations" : "Field progress"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {workspaceMode() === "external_sandbox"
              ? "Razorpay Test Mode and synthetic operations."
              : "Live scoped metrics derived from confirmed ledger postings and accepted field activities."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge mode={workspaceMode()} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Refresh reports
          </Button>
          {reports && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="no-print"
              onClick={() => window.print()}
            >
              <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
              Print summary
            </Button>
          )}
        </div>
      </div>

      {reports && (
        <div className="space-y-6">
          <Card className="no-print">
            <CardContent className="flex flex-wrap items-center gap-4 p-4">
              <div className="w-full max-w-xs space-y-1">
                <Label htmlFor="report-scope-select">Report scope</Label>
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
                    <NativeSelect
                      id="report-scope-select"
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
                    </NativeSelect>
                  )}
                </Load>
              </div>
            </CardContent>
          </Card>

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
              return jsonObject(data)
            }}
          >
            {(summary) => {
              const ageing = jsonObject(summary.ageing)
              const ageingData = [
                { bucket: "Under 30 days", cases: Number(ageing.under30 ?? 0) },
                {
                  bucket: "30 to 59 days",
                  cases: Number(ageing.dpd30to59 ?? 0),
                },
                {
                  bucket: "60 to 89 days",
                  cases: Number(ageing.dpd60to89 ?? 0),
                },
                {
                  bucket: "90 days or more",
                  cases: Number(ageing.atLeast90 ?? 0),
                },
              ]
              const activityData = [
                { name: "Visits", count: Number(summary.visits ?? 0) },
                { name: "Calls", count: Number(summary.calls ?? 0) },
                { name: "Notes", count: Number(summary.notes ?? 0) },
              ]
              const totalActivity = activityData.reduce((s, d) => s + d.count, 0)

              return (
                <div className="space-y-6">
                  <section aria-labelledby="collection-cost-heading">
                    <h2
                      id="collection-cost-heading"
                      className="mb-3 text-lg font-semibold text-navy"
                    >
                      Collection and cost
                    </h2>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <KpiCard
                        label="Cases with full settlement"
                        value={`${String(summary.paid_cases ?? 0)} of ${String(summary.cases ?? 0)}`}
                        subtitle="Confirmed full ledger settlement"
                        icon={<CheckCircle2 className="size-4" />}
                        tone="success"
                      />
                      <KpiCard
                        label="Amount collected"
                        value={rupees(summary.collected_minor)}
                        subtitle={`Of ${rupees(summary.opening_minor)} opening due`}
                        icon={<IndianRupee className="size-4" />}
                        tone="default"
                      />
                      <KpiCard
                        label="Collection rate"
                        value={
                          summary.collection_pct === null
                            ? "Unavailable"
                            : String(summary.collection_pct) + "%"
                        }
                        subtitle="Net collected ÷ opening due"
                        icon={<TrendingUp className="size-4" />}
                        tone="navy"
                      />
                      <KpiCard
                        label="Remaining balance"
                        value={rupees(summary.outstanding_minor)}
                        subtitle="Open recoverable balance"
                        tone="warning"
                      />
                      <KpiCard
                        label="Recorded costs"
                        value={rupees(summary.cost_minor)}
                        subtitle={`Across ${String(summary.cost_entries ?? 0)} entries`}
                        tone="default"
                      />
                      <KpiCard
                        label="Recorded cost per recovered case"
                        value={rupees(summary.cost_per_recovered_minor)}
                        subtitle="Requires ≥1 fully settled case"
                        tone="navy"
                      />
                    </div>
                  </section>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <ChartCard
                      title="Open case ageing"
                      description="Distribution of open overdue cases across DPD buckets"
                      empty={ageingData.every((d) => d.cases === 0)}
                      emptyMessage="No open overdue cases in this scope."
                      chart={
                        <div className="h-64 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={ageingData}>
                              <CartesianGrid
                                strokeDasharray="3 3"
                                stroke="#E2E8F0"
                                vertical={false}
                              />
                              <XAxis
                                dataKey="bucket"
                                tick={{ fontSize: 11, fill: "#475569" }}
                              />
                              <YAxis
                                allowDecimals={false}
                                tick={{ fontSize: 11, fill: "#475569" }}
                              />
                              <Tooltip />
                              <Bar
                                isAnimationActive={false}
                                dataKey="cases"
                                name="Open Cases"
                                fill="#1D4ED8"
                                radius={[4, 4, 0, 0]}
                              />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      }
                      table={
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Bucket</TableHead>
                              <TableHead className="text-right">Cases</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {ageingData.map((row) => (
                              <TableRow key={row.bucket}>
                                <TableCell>{row.bucket}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {row.cases}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      }
                    />

                    <section aria-labelledby="accepted-activity-heading">
                      <ChartCard
                        title="Accepted field activity"
                        titleId="accepted-activity-heading"
                        description={`${String(summary.visits ?? 0)} visits · ${String(summary.calls ?? 0)} calls · ${String(summary.notes ?? 0)} notes`}
                        empty={totalActivity === 0}
                        emptyMessage="No accepted field activities recorded yet."
                        chart={
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  isAnimationActive={false}
                                  data={activityData}
                                  dataKey="count"
                                  nameKey="name"
                                  innerRadius={52}
                                  outerRadius={86}
                                  paddingAngle={3}
                                >
                                  {activityData.map((entry, idx) => (
                                    <Cell
                                      key={entry.name}
                                      fill={
                                        ACTIVITY_COLORS[
                                          idx % ACTIVITY_COLORS.length
                                        ]
                                      }
                                    />
                                  ))}
                                </Pie>
                                <Tooltip />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        }
                        table={
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Activity</TableHead>
                                <TableHead className="text-right">
                                  Accepted Count
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {activityData.map((row) => (
                                <TableRow key={row.name}>
                                  <TableCell>{row.name}</TableCell>
                                  <TableCell className="text-right tabular-nums">
                                    {row.count}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        }
                      />
                    </section>
                  </div>
                </div>
              )
            }}
          </Load>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            {reports ? (
              <Award className="size-4 text-primary" aria-hidden="true" />
            ) : (
              <Activity className="size-4 text-primary" aria-hidden="true" />
            )}
            <span>
              {reports ? "Agent activity rankings" : "My activities"}
            </span>
          </CardTitle>
          <CardDescription className="text-xs">
            {reports
              ? "Dense-ranked strictly from accepted server-verified visits, calls, and notes."
              : "Your accepted field contributions and active assigned workload."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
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
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {reports && <TableHead>Rank</TableHead>}
                        <TableHead>Agent</TableHead>
                        <TableHead className="text-right">Visits</TableHead>
                        <TableHead className="text-right">Calls</TableHead>
                        <TableHead className="text-right">Notes</TableHead>
                        <TableHead className="text-right">
                          Active Cases
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item) => (
                        <TableRow key={item.agent_id}>
                          {reports && (
                            <TableCell className="font-semibold tabular-nums">
                              {item.rank !== null ? (
                                <StatusPill tone="navy">
                                  #{item.rank}
                                </StatusPill>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Unranked
                                </span>
                              )}
                            </TableCell>
                          )}
                          <TableCell className="font-medium text-foreground">
                            {item.alias}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.visits}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.calls}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.notes}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {item.active_assignments}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="p-6">
                  <EmptyState
                    icon={<Activity className="size-5" />}
                    title="No accepted activity in this scope"
                    description="Accepted calls, visits, and borrower notes will populate performance metrics automatically."
                  />
                </div>
              )
            }
          </Load>
        </CardContent>
      </Card>
    </div>
  )
}
