import { useRef, useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  CheckCircle2,
  GitBranch,
  HeartHandshake,
  MapPin,
  MessageSquareHeart,
  Play,
  RotateCcw,
  Sliders,
  XCircle,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
import { StatusPill } from "@/components/data/StatusBadge"
import { PolicyConfigEditor } from "@/components/governance/PolicyConfigEditor"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { workspaceClient } from "@/services/workspace"
import type { Json } from "@/types/database"
import {
  formatDateTime,
  formatINR,
  formatLabel,
  jsonObject,
  jsonRecords,
  paiseFromRupees,
} from "@/utils/format"

const display = (value: Json | undefined) =>
  String(value ?? "Unavailable").replaceAll("_", " ")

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
        <StatusNotice message={feedback} variant="info" />
        <StatusNotice message={error} variant="error" />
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
          <div className="space-y-1.5">
            <Label htmlFor="intelligence-scope">Branch and portfolio</Label>
            <NativeSelect
              id="intelligence-scope"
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
            </NativeSelect>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No authorized scopes.</p>
        )
      }
    </Load>
  )
}

const twinNumericAssumptions = [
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
    key: "field_effort_capacity",
    label: "Daily field capacity (effort points)",
    value: 4,
    max: 1000,
  },
  {
    key: "days",
    label: "Scenario horizon (days)",
    value: 7,
    max: 30,
    min: 1,
  },
]

export function Strategies({ member }: { member: Membership }) {
  const [scope, setScope] = useState("")
  const [selected, select] = useState("")
  const op = useOperation()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Recovery Digital Twin
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare recovery strategies on a frozen cohort before execution.
          Simulations produce zero operational side effects.
        </p>
      </div>

      <Alert className="border-blue-200 bg-accent text-navy">
        <GitBranch className="size-4 text-primary" />
        <AlertTitle className="text-xs font-semibold uppercase">
          Simulation Sandbox Isolation
        </AlertTitle>
        <AlertDescription className="text-xs text-muted-foreground">
          Estimates use 25 deterministic seeded trials on a frozen snapshot and
          never enter operational queues or financial ledgers.
        </AlertDescription>
      </Alert>

      {op.status}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Scenario Assumptions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const [branch, portfolio] = scope.split("/")
                void op.run(async () => {
                  const digitalCost = paiseFromRupees(
                    String(form.get("digital_cost_inr") ?? ""),
                    0,
                  )
                  const fieldCost = paiseFromRupees(
                    String(form.get("field_cost_inr") ?? ""),
                    0,
                  )
                  if (digitalCost === null || fieldCost === null) {
                    throw Error("Enter valid INR cost assumptions.")
                  }
                  const assumptionsPayload: Record<string, number> = {
                    digital_cost_minor: digitalCost,
                    field_cost_minor: fieldCost,
                  }
                  for (const item of twinNumericAssumptions) {
                    assumptionsPayload[item.key] = Number(form.get(item.key))
                  }
                  const { data, error } = await workspaceClient().rpc(
                    "run_strategy_simulation",
                    {
                      p_org: member.org_id,
                      p_branch: branch,
                      p_portfolio: portfolio,
                      p_seed: Number(form.get("seed")),
                      p_assumptions: assumptionsPayload,
                    },
                  )
                  if (error) throw error
                  select(data)
                  return "Strategy comparison saved."
                })
              }}
              className="space-y-3.5"
            >
              <ScopeSelect member={member} scope={scope} onChange={setScope} />

              <div className="space-y-1.5">
                <Label htmlFor="twin-seed">Random seed</Label>
                <Input
                  id="twin-seed"
                  name="seed"
                  type="number"
                  step="1"
                  min="0"
                  max="2147483647"
                  defaultValue="21"
                  required
                />
              </div>

              {twinNumericAssumptions.map((item) => (
                <div key={item.key} className="space-y-1.5">
                  <Label htmlFor={`twin-${item.key}`}>{item.label}</Label>
                  <Input
                    id={`twin-${item.key}`}
                    name={item.key}
                    type="number"
                    step="1"
                    min={item.min ?? 0}
                    max={item.max}
                    defaultValue={item.value}
                    required
                  />
                </div>
              ))}

              <div className="space-y-1.5">
                <Label htmlFor="twin-digital-cost">
                  Cost per digital action (INR ₹)
                </Label>
                <CurrencyInput
                  id="twin-digital-cost"
                  name="digital_cost_inr"
                  defaultMinor={100}
                  minMinor={0}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="twin-field-cost">
                  Cost per field visit (INR ₹)
                </Label>
                <CurrencyInput
                  id="twin-field-cost"
                  name="field_cost_inr"
                  defaultMinor={25000}
                  minMinor={0}
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={!scope || op.busy}
                className="w-full"
              >
                <Play className="mr-1.5 size-4" aria-hidden="true" />
                Compare strategies
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-8">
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
              if (!run) {
                return (
                  <EmptyState
                    icon={<GitBranch className="size-5" />}
                    title="No simulation runs saved"
                    description="Select an authorized scope and click Compare strategies to model digital vs field performance."
                  />
                )
              }
              const entries = Object.entries(jsonObject(run.results))
              const chartRows = entries.map(([name, row]) => {
                const res = jsonObject(row)
                return {
                  strategy: formatLabel(name),
                  recoveryInr:
                    Number(res.estimated_recovered_minor ?? 0) / 100,
                  costInr: Number(res.estimated_cost_minor ?? 0) / 100,
                }
              })

              return (
                <div className="space-y-6">
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <CardTitle className="text-base font-semibold">
                          Saved simulations
                        </CardTitle>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={op.busy}
                          onClick={() =>
                            void op.run(async () => {
                              const { data, error } =
                                await workspaceClient().rpc(
                                  "replay_strategy_simulation",
                                  { p_run: run.id },
                                )
                              if (error) throw error
                              return JSON.stringify(data) ===
                                JSON.stringify(run.results)
                                ? "Frozen simulation reproduced."
                                : "Replay differs from saved results."
                            })
                          }
                        >
                          <RotateCcw
                            className="mr-1.5 size-3.5"
                            aria-hidden="true"
                          />
                          Replay frozen simulation
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                        <div className="space-y-1">
                          <Label htmlFor="twin-run-select">Run</Label>
                          <NativeSelect
                            id="twin-run-select"
                            value={run.id}
                            onChange={(event) => select(event.target.value)}
                          >
                            {runs.map((item) => (
                              <option key={item.id} value={item.id}>
                                {formatDateTime(item.created_at)} · seed{" "}
                                {item.seed}
                              </option>
                            ))}
                          </NativeSelect>
                        </div>
                        <div className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs">
                          <span className="text-muted-foreground">
                            Snapshot hash:{" "}
                          </span>
                          <code className="font-mono text-foreground">
                            {run.snapshot_hash.slice(0, 16)}…
                          </code>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <ChartCard
                    title="Modeled Recovery vs Operational Cost (INR)"
                    description="Estimated comparison across the same frozen cohort"
                    empty={entries.length === 0}
                    emptyMessage="No eligible open cases were available in the frozen cohort."
                    chart={
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartRows}>
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#E2E8F0"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="strategy"
                              tick={{ fontSize: 12, fill: "#475569" }}
                            />
                            <YAxis tick={{ fontSize: 12, fill: "#475569" }} />
                            <Tooltip
                              formatter={(value) =>
                                new Intl.NumberFormat("en-IN", {
                                  style: "currency",
                                  currency: "INR",
                                }).format(Number(value ?? 0))
                              }
                            />
                            <Legend />
                            <Bar
                              isAnimationActive={false}
                              dataKey="recoveryInr"
                              name="Estimated Recovery (₹)"
                              fill="#0D9488"
                              radius={[4, 4, 0, 0]}
                            />
                            <Bar
                              isAnimationActive={false}
                              dataKey="costInr"
                              name="Estimated Cost (₹)"
                              fill="#0F2744"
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
                            <TableHead>Strategy</TableHead>
                            <TableHead className="text-right">
                              Est. Recovery
                            </TableHead>
                            <TableHead className="text-right">
                              Est. Cost
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {chartRows.map((r) => (
                            <TableRow key={r.strategy}>
                              <TableCell>{r.strategy}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                ₹{r.recoveryInr.toFixed(2)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                ₹{r.costInr.toFixed(2)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    }
                  />

                  {entries.length > 0 && (
                    <div className="grid gap-4 md:grid-cols-3">
                      {entries.map(([name, row]) => {
                        const result = jsonObject(row)
                        return (
                          <Card key={name} className="border-border bg-card">
                            <CardHeader className="pb-2">
                              <h3 className="text-sm font-semibold text-navy">
                                {formatLabel(name)}
                              </h3>
                            </CardHeader>
                            <CardContent className="space-y-2 text-xs">
                              <div>
                                <p className="text-muted-foreground">
                                  Estimated Recovery
                                </p>
                                <p className="text-lg font-bold text-emerald-700 tabular-nums">
                                  {formatINR(result.estimated_recovered_minor)}
                                </p>
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                  Range:{" "}
                                  {formatINR(result.min_recovered_minor)} to{" "}
                                  {formatINR(result.max_recovered_minor)}
                                </p>
                              </div>
                              <div className="flex justify-between border-t border-border pt-2">
                                <span className="text-muted-foreground">
                                  Est. Cost
                                </span>
                                <span className="font-semibold tabular-nums">
                                  {formatINR(result.estimated_cost_minor)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                  Field Visits / Effort
                                </span>
                                <span className="tabular-nums">
                                  {String(result.field_visits ?? 0)} /{" "}
                                  {String(result.field_effort ?? 0)} pts
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">
                                  Digital Actions
                                </span>
                                <span className="tabular-nums">
                                  {String(result.digital_contacts ?? 0)}
                                </span>
                              </div>
                              <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>Held / Beyond Cap</span>
                                <span className="tabular-nums">
                                  {String(result.held_or_ineligible ?? 0)} /{" "}
                                  {String(result.capacity_review ?? 0)}
                                </span>
                              </div>
                            </CardContent>
                          </Card>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            }}
          </Load>
        </div>
      </div>
    </div>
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Policy learning
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Compare candidate scoring weights against stored assessments and
          verified local postings before proposing an independently approved
          revision.
        </p>
      </div>

      {op.status}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Sliders className="size-4 text-primary" aria-hidden="true" />
            <span>Candidate Evaluation &amp; Rollback</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={evaluate} className="space-y-4">
            <div className="max-w-sm">
              <ScopeSelect
                member={member}
                scope={scope}
                onChange={(value) => {
                  setScope(value)
                  setCandidate("")
                  setPreview(null)
                }}
              />
            </div>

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
                  <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-secondary/30 p-3.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const active = items.find((v) => v.state === "active")
                        if (active)
                          setCandidate(JSON.stringify(active.config, null, 2))
                      }}
                      disabled={!items.some((v) => v.state === "active")}
                    >
                      Load current policy
                    </Button>
                    {items.some((v) => v.state === "superseded") && (
                      <div className="w-64 space-y-1">
                        <Label htmlFor="rollback-source" className="text-xs">
                          Rollback source
                        </Label>
                        <NativeSelect id="rollback-source" name="rollback">
                          <option value="">
                            Choose an earlier approved version
                          </option>
                          {items
                            .filter((v) => v.state === "superseded")
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                POL-{v.id.replaceAll("-", "").toUpperCase().slice(0, 6)} ({v.id.slice(0, 8)})
                              </option>
                            ))}
                        </NativeSelect>
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="outline"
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
                            {
                              p_version: source,
                              p_expires: expiry.toISOString(),
                            },
                          )
                          if (error) throw error
                          return "Rollback proposed for independent L1 approval."
                        })
                      }}
                    >
                      Propose rollback
                    </Button>
                  </div>
                )}
              </Load>
            )}

            <PolicyConfigEditor
              labelText="Candidate policy JSON"
              value={candidate}
              onChange={setCandidate}
            />

            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="learning-expires">
                Proposal expires (local time)
              </Label>
              <Input
                id="learning-expires"
                type="datetime-local"
                name="expires"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!scope || op.busy}>
                Compare candidate
              </Button>
              <Button
                type="submit"
                name="propose"
                variant="outline"
                disabled={!scope || op.busy}
              >
                Propose evaluated candidate
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Retrospective comparison
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Scored Cohort"
                value={display(jsonObject(preview).sample_size)}
                subtitle="Evaluated historical cases"
              />
              <KpiCard
                label="Verified Posting Coverage"
                value={display(jsonObject(preview).posted_sample)}
                subtitle="Cases with confirmed ledger events"
                tone="success"
              />
              <KpiCard
                label="Mean Priority Shift"
                value={`${display(jsonObject(preview).baseline_mean)} → ${display(jsonObject(preview).candidate_mean)}`}
                subtitle="Baseline vs candidate mean"
                tone="navy"
              />
              <KpiCard
                label="Priority Changes"
                value={display(jsonObject(preview).changed_priority)}
                subtitle="Cases shifted in score/priority"
                tone="warning"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Use a measured pilot to evaluate changes in recovery outcomes.
            </p>
          </CardContent>
        </Card>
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
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
                <CardTitle className="text-base font-semibold">
                  Evaluated proposals
                </CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link to="/l1/policies">Open independent policy approval</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {items.map((item) => (
                    <li
                      key={item.proposal_id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <RefChip id={item.proposal_id} prefix="POL" />
                      <span className="text-muted-foreground tabular-nums">
                        {display(jsonObject(item.summary).sample_size)} scored
                        cases ·{" "}
                        {display(jsonObject(item.summary).changed_priority)}{" "}
                        changed
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )
        }
      </Load>
    </div>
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
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <HeartHandshake
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <span>Repayment support</span>
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              Borrower hardship statements are preserved verbatim and reviewed
              by an authorized manager.
            </CardDescription>
          </div>
          {!form && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/${member.role}/cases/${caseId}/support`}>
                Open repayment support
              </Link>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {form && (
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
                if (jsonObject(data).outcome !== "pending_review")
                  throw Error(display(jsonObject(data).outcome))
                prior.current = undefined
                receipt.reset()
                return "Support request sent for human review."
              })
            }}
            className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="support-circumstance">Circumstance</Label>
                <NativeSelect id="support-circumstance" name="circumstance">
                  <option value="income_timing">Income timing</option>
                  <option value="income_loss">Income loss</option>
                  <option value="unexpected_expense">Unexpected expense</option>
                  <option value="other">Other</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="support-language">Original language</Label>
                <NativeSelect id="support-language" name="language">
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                  <option value="mr">मराठी</option>
                  <option value="other">Other</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="support-words">
                Describe your circumstances
              </Label>
              <Textarea
                id="support-words"
                name="words"
                required
                maxLength={2000}
                rows={4}
                placeholder="Share your repayment difficulty in your preferred language…"
              />
            </div>
            <Button type="submit" disabled={op.busy} className="w-full sm:w-auto">
              Request support
            </Button>
          </form>
        )}

        {op.status}

        <Load
          key={op.revision}
          fetchData={async () => {
            const { data, error } = await workspaceClient().rpc(
              "support_status",
              { p_case: caseId },
            )
            if (error) throw error
            return jsonRecords(data)
          }}
        >
          {(items) =>
            items.length > 0 ? (
              <ul className="space-y-2.5">
                {items.map((item) => (
                  <li
                    key={String(item.id)}
                    className="rounded-md border border-border bg-card p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusPill
                        tone={
                          item.state === "approved"
                            ? "success"
                            : item.state === "declined"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {formatLabel(item.state)}
                      </StatusPill>
                      {item.approved_option && (
                        <span className="text-xs font-semibold text-navy">
                          {formatLabel(item.approved_option)}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-foreground">
                      {String(item.original_words)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                No repayment support requests on this case.
              </p>
            )
          }
        </Load>
      </CardContent>
    </Card>
  )
}

export function SupportReview({ member }: { member: Membership }) {
  const op = useOperation()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Support reviews
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review borrower hardship circumstances and approve or decline
          recommended repayment support options.
        </p>
      </div>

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
            <ul className="space-y-3">
              {items.map((item) => (
                <li key={item.id}>
                  <Card>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/${member.role}/cases/${item.case_id}`}
                          className="hover:underline"
                        >
                          <RefChip id={item.case_id} prefix="CASE" />
                        </Link>
                        <div className="flex flex-wrap gap-1.5">
                          <StatusPill tone="info">
                            {formatLabel(item.circumstance)}
                          </StatusPill>
                          <StatusPill tone="neutral">
                            {formatLabel(item.language)}
                          </StatusPill>
                        </div>
                      </div>

                      <blockquote className="rounded-md border-l-4 border-primary bg-secondary/40 p-3 text-sm text-foreground">
                        {item.original_words}
                      </blockquote>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-muted-foreground">
                          Proposed option:{" "}
                          <strong className="text-navy">
                            {formatLabel(item.suggested_option)}
                          </strong>
                        </span>
                        {item.filed_by !== member.id && (
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={op.busy}
                              onClick={() =>
                                void op.run(async () => {
                                  const { data, error } =
                                    await workspaceClient().rpc(
                                      "review_support_request",
                                      { p_id: item.id, p_approve: true },
                                    )
                                  if (error) throw error
                                  return (
                                    "Support · " +
                                    display(jsonObject(data).outcome)
                                  )
                                })
                              }
                            >
                              <CheckCircle2
                                className="mr-1.5 size-3.5"
                                aria-hidden="true"
                              />
                              Approve support
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={op.busy}
                              onClick={() =>
                                void op.run(async () => {
                                  const { data, error } =
                                    await workspaceClient().rpc(
                                      "review_support_request",
                                      { p_id: item.id, p_approve: false },
                                    )
                                  if (error) throw error
                                  return (
                                    "Support · " +
                                    display(jsonObject(data).outcome)
                                  )
                                })
                              }
                            >
                              <XCircle
                                className="mr-1.5 size-3.5"
                                aria-hidden="true"
                              />
                              Decline support
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<HeartHandshake className="size-5" />}
              title="No open support reviews"
              description="Pending borrower hardship requests will appear here for human manager decision."
            />
          )
        }
      </Load>
    </div>
  )
}

export function MoodReview({ caseId }: { caseId: string }) {
  const op = useOperation()

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <MessageSquareHeart
            className="size-4 text-primary"
            aria-hidden="true"
          />
          <span>Repayment mood review</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Human-reviewed sentiment never increases risk scores or collection
          pressure.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
            return { notes: notes.data, mood: jsonObject(mood.data) }
          }}
        >
          {({ notes, mood }) => (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">
                  Latest reviewed mood:
                </span>
                <StatusPill tone="info">{formatLabel(mood.label)}</StatusPill>
              </div>
              {notes.length ? (
                <ul className="space-y-3">
                  {notes.map((note) => (
                    <li
                      key={note.id}
                      className="rounded-lg border border-border bg-secondary/20 p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <StatusPill tone="neutral">
                          {formatLabel(note.language)}
                        </StatusPill>
                      </div>
                      <p className="mb-3 text-sm text-foreground">
                        {note.original_words}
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
                        className="flex flex-wrap items-end gap-2"
                      >
                        <div className="w-44 space-y-1">
                          <Label
                            htmlFor={`mood-label-${note.id}`}
                            className="text-xs"
                          >
                            Review label
                          </Label>
                          <NativeSelect
                            id={`mood-label-${note.id}`}
                            name="label"
                            className="h-9 text-xs"
                          >
                            <option value="unknown">Unknown</option>
                            <option value="neutral">Neutral</option>
                            <option value="mixed">Mixed</option>
                            <option value="positive">Positive</option>
                            <option value="negative">Negative</option>
                          </NativeSelect>
                        </div>
                        <Button type="submit" size="sm" disabled={op.busy}>
                          Save mood review
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No accepted notes to review.
                </p>
              )}
            </div>
          )}
        </Load>
      </CardContent>
    </Card>
  )
}

export function RegionalMood({ member }: { member: Membership }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Regional repayment mood
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Human-reviewed notes from the last 30 days aggregated across distinct
          borrowers. Cohorts smaller than 3 people remain suppressed.
        </p>
      </div>

      <Load
        fetchData={async () => {
          const { data, error } = await workspaceClient().rpc("regional_mood", {
            p_org: member.org_id,
            p_days: 30,
          })
          if (error) throw error
          return jsonRecords(data)
        }}
      >
        {(items) =>
          items.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => {
                const mood = String(item.mood ?? "insufficient")
                const tone =
                  mood === "positive"
                    ? "success"
                    : mood === "negative"
                      ? "danger"
                      : mood === "mixed"
                        ? "warning"
                        : "neutral"
                const pct =
                  item.coverage_pct != null ? Number(item.coverage_pct) : null
                return (
                  <Card key={String(item.state) + String(item.city)}>
                    <CardContent className="space-y-3 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MapPin
                            className="size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <div>
                            <h2 className="text-sm font-semibold text-navy">
                              {String(item.state)}
                            </h2>
                            <p className="text-xs text-muted-foreground">
                              {item.city ? String(item.city) : "State total"}
                            </p>
                          </div>
                        </div>
                        <StatusPill tone={tone}>{formatLabel(mood)}</StatusPill>
                      </div>

                      {pct !== null ? (
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                            <span>Sample coverage</span>
                            <span>
                              {String(item.reviewed)} of {String(item.eligible)}{" "}
                              reviewed ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Insufficient sample coverage (&lt;3 eligible distinct
                          borrowers).
                        </p>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ) : (
            <EmptyState
              icon={<MessageSquareHeart className="size-5" />}
              title="No eligible geography or reviewed notes"
              description="Once opted-in borrower geography and human-reviewed notes exist for this scope, city and state repayment mood will appear here."
            />
          )
        }
      </Load>
    </div>
  )
}
