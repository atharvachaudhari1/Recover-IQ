import { useState } from "react"
import { Link } from "react-router"
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HeartHandshake,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Load, type Membership } from "@/components/Load"
import { ChartCard } from "@/components/data/ChartCard"
import { KpiCard } from "@/components/data/KpiCard"
import { ModeBadge, StatusPill } from "@/components/data/StatusBadge"
import { DashboardSkeleton } from "@/components/common/StateFeedback"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  formatDateTime,
  formatINR,
  formatLabel,
  jsonObject,
  jsonRecords,
} from "@/utils/format"

export function RoleOverview({ member }: { member: Membership }) {
  const [revision, setRevision] = useState(0)
  const role = member.role
  const base = "/" + role

  return (
    <div className="mb-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            {role === "executive"
              ? "Executive Portfolio Overview"
              : role === "l1"
                ? "L1 Portfolio Command Center"
                : "L2 Branch Operations Overview"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {member.org_name ?? "Authorized Organization"} · Live scoped
            collections, ageing buckets, and operational workload.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge mode={workspaceMode()} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevision((r) => r + 1)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <Load
        key={revision}
        loadingFallback={<DashboardSkeleton />}
        fetchData={async () => {
          const client = workspaceClient()
          const [
            summaryRes,
            workRes,
            perfRes,
            supportRes,
            policyRes,
            moodRes,
            intakeRes,
          ] = await Promise.all([
            client.rpc("operations_summary", { p_org: member.org_id }),
            role === "executive"
              ? Promise.resolve({ count: 0, error: null })
              : client
                  .from("work_items")
                  .select("id", { count: "exact", head: true })
                  .eq("org_id", member.org_id)
                  .is("resolved_at", null),
            client.rpc("field_performance", { p_org: member.org_id }),
            role === "executive"
              ? Promise.resolve({ count: 0, error: null })
              : client
                  .from("hardship_requests")
                  .select("id", { count: "exact", head: true })
                  .eq("org_id", member.org_id)
                  .eq("state", "pending"),
            role === "l1"
              ? client
                  .from("policy_versions")
                  .select("id", { count: "exact", head: true })
                  .eq("org_id", member.org_id)
                  .eq("state", "proposed")
                  .neq("proposed_by", member.id)
              : Promise.resolve({ count: 0, error: null }),
            role === "executive"
              ? client.rpc("regional_mood", {
                  p_org: member.org_id,
                  p_days: 30,
                })
              : Promise.resolve({ data: [], error: null }),
            role === "l1"
              ? client
                  .from("intake_batches")
                  .select("id,created_at,summary")
                  .eq("org_id", member.org_id)
                  .order("created_at", { ascending: false })
                  .order("id")
                  .limit(3)
              : Promise.resolve({ data: [], error: null }),
          ])
          if (summaryRes.error) throw summaryRes.error
          if (workRes.error) throw workRes.error
          if (perfRes.error) throw perfRes.error
          if (supportRes.error) throw supportRes.error
          if (policyRes.error) throw policyRes.error
          if (moodRes.error) throw moodRes.error
          if (intakeRes.error) throw intakeRes.error
          return {
            summary: jsonObject(summaryRes.data),
            openWorkItems: workRes.count ?? 0,
            performance: perfRes.data ?? [],
            pendingSupport: supportRes.count ?? 0,
            peerApprovable: policyRes.count ?? 0,
            stateMood: jsonRecords(moodRes.data).filter((row) => !row.city),
            batches: intakeRes.data ?? [],
          }
        }}
      >
        {({
          summary,
          openWorkItems,
          performance,
          pendingSupport,
          peerApprovable,
          stateMood,
          batches,
        }) => {
          const ageing = jsonObject(summary.ageing)
          const ageingRows = [
            { bucket: "< 30 DPD", count: Number(ageing.under30 ?? 0) },
            { bucket: "30–59 DPD", count: Number(ageing.dpd30to59 ?? 0) },
            { bucket: "60–89 DPD", count: Number(ageing.dpd60to89 ?? 0) },
            { bucket: "90+ DPD", count: Number(ageing.atLeast90 ?? 0) },
          ]
          const totalOpenAgeing = ageingRows.reduce((s, r) => s + r.count, 0)
          return (
            <div className="space-y-6">
              {role !== "executive" &&
                (openWorkItems > 0 ||
                  pendingSupport > 0 ||
                  peerApprovable > 0) && (
                  <Alert className="border-amber-200 bg-amber-50 text-amber-950">
                    <ShieldAlert className="size-4 text-amber-700" />
                    <AlertTitle className="font-semibold">
                      Action Items Requiring Attention
                    </AlertTitle>
                    <AlertDescription className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-amber-900">
                      {openWorkItems > 0 && (
                        <Link
                          to={base + "/reviews"}
                          className="font-semibold underline"
                        >
                          {openWorkItems} open review{" "}
                          {openWorkItems === 1 ? "item" : "items"}
                        </Link>
                      )}
                      {pendingSupport > 0 && (
                        <Link
                          to={base + "/support"}
                          className="font-semibold underline"
                        >
                          {pendingSupport} pending hardship{" "}
                          {pendingSupport === 1 ? "request" : "requests"}
                        </Link>
                      )}
                      {peerApprovable > 0 && (
                        <Link
                          to="/l1/policies"
                          className="font-semibold underline"
                        >
                          {peerApprovable} policy{" "}
                          {peerApprovable === 1 ? "proposal" : "proposals"}{" "}
                          awaiting peer approval
                        </Link>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard
                  label="Net Collected"
                  value={formatINR(summary.collected_minor)}
                  subtitle={`Of ${formatINR(summary.opening_minor)} opening due`}
                  icon={<IndianRupee className="size-4" />}
                  tone="success"
                />
                <KpiCard
                  label="Collection Rate"
                  value={
                    summary.collection_pct == null
                      ? "Unavailable"
                      : `${summary.collection_pct}%`
                  }
                  subtitle={`${String(summary.paid_cases ?? 0)} of ${String(summary.cases ?? 0)} cases settled`}
                  icon={<TrendingUp className="size-4" />}
                  tone="default"
                />
                <KpiCard
                  label="Remaining Balance"
                  value={formatINR(summary.outstanding_minor)}
                  subtitle={`${totalOpenAgeing} open cases across DPD buckets`}
                  icon={<AlertTriangle className="size-4" />}
                  tone="warning"
                />
                <KpiCard
                  label="Cost / Recovered Case"
                  value={formatINR(summary.cost_per_recovered_minor)}
                  subtitle={`${formatINR(summary.cost_minor)} across ${String(summary.cost_entries ?? 0)} cost entries`}
                  icon={<CheckCircle2 className="size-4" />}
                  tone="navy"
                />
              </div>

              {role === "executive" && (
                <Card>
                  <CardHeader>
                    <CardTitle>Regional repayment mood</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-start justify-between gap-3">
                    {stateMood.length ? (
                      <ul className="flex flex-wrap gap-2">
                        {stateMood.map((row) => (
                          <li key={String(row.state)}>
                            <StatusPill>
                              {String(row.state)} · {formatLabel(row.mood)}
                            </StatusPill>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No eligible state summaries in the last 30 days.
                      </p>
                    )}
                    <Link
                      className="text-sm font-medium text-primary underline"
                      to="/executive/sentiment"
                    >
                      View state and city coverage
                    </Link>
                  </CardContent>
                </Card>
              )}

              {role === "l1" && (
                <Card>
                  <CardHeader>
                    <CardTitle>Recent CSV imports</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {batches.length ? (
                      <ul className="divide-y divide-border">
                        {batches.map((batch) => (
                          <li
                            key={batch.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <time dateTime={batch.created_at}>
                              {formatDateTime(batch.created_at)}
                            </time>
                            <span className="text-muted-foreground">
                              {String(jsonObject(batch.summary).created ?? 0)}{" "}
                              cases created
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No imports in your authorized scopes.
                      </p>
                    )}
                    <Link
                      className="text-sm font-medium text-primary underline"
                      to="/l1/intake"
                    >
                      Open import history
                    </Link>
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <ChartCard
                    title="Open Case Ageing by DPD Bucket"
                    description="Computed from open cases in your authorized portfolio scopes"
                    empty={totalOpenAgeing === 0}
                    emptyMessage="No open overdue cases in the current scope."
                    chart={
                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={ageingRows}
                            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="#E2E8F0"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="bucket"
                              tick={{ fontSize: 12, fill: "#475569" }}
                              axisLine={{ stroke: "#CBD5E1" }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 12, fill: "#475569" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#FFFFFF",
                                borderColor: "#E2E8F0",
                                borderRadius: "8px",
                                fontSize: "12px",
                              }}
                            />
                            <Bar
                              isAnimationActive={false}
                              dataKey="count"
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
                            <TableHead>DPD Bucket</TableHead>
                            <TableHead className="text-right">
                              Open Cases
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {ageingRows.map((row) => (
                            <TableRow key={row.bucket}>
                              <TableCell className="font-medium">
                                {row.bucket}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {row.count}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    }
                  />
                </div>

                <Card className="border-border bg-card shadow-xs lg:col-span-5">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base font-semibold">
                        Field Activity &amp; Team Capacity
                      </CardTitle>
                      <Link
                        to={base + "/reports"}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Full reports
                        <ArrowRight className="size-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-secondary/40 p-3 text-center">
                      <div>
                        <p className="text-lg font-bold text-navy tabular-nums">
                          {String(summary.visits ?? 0)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Visits
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-navy tabular-nums">
                          {String(summary.calls ?? 0)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Calls
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-navy tabular-nums">
                          {String(summary.notes ?? 0)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Notes
                        </p>
                      </div>
                    </div>

                    {performance.length > 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-muted-foreground uppercase">
                          Active Agents ({performance.length})
                        </p>
                        <ul className="divide-y divide-border rounded-md border border-border">
                          {performance.slice(0, 4).map((ag) => (
                            <li
                              key={ag.agent_id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-foreground">
                                  {ag.rank !== null ? `#${ag.rank} ` : ""}
                                  {ag.alias}
                                </span>
                                <p className="text-[11px] text-muted-foreground">
                                  {ag.visits}v · {ag.calls}c · {ag.notes}n
                                </p>
                              </div>
                              <span className="shrink-0 rounded bg-secondary px-2 py-0.5 font-medium text-foreground tabular-nums">
                                {ag.active_assignments} active
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No accepted field activity recorded yet.
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {role === "l1" && (
                        <>
                          <Button asChild size="sm" variant="outline">
                            <Link to="/l1/intake">Import CSV</Link>
                          </Button>
                          <Button asChild size="sm" variant="outline">
                            <Link to="/l1/strategies">Digital Twin</Link>
                          </Button>
                        </>
                      )}
                      {role === "l2" && (
                        <>
                          <Button asChild size="sm" variant="outline">
                            <Link to="/l2/assignments">
                              <ClipboardCheck
                                className="mr-1.5 size-3.5"
                                aria-hidden="true"
                              />
                              Assign Queue
                            </Link>
                          </Button>
                          <Button asChild size="sm" variant="outline">
                            <Link to="/l2/field">
                              <HeartHandshake
                                className="mr-1.5 size-3.5"
                                aria-hidden="true"
                              />
                              Verify Visits
                            </Link>
                          </Button>
                        </>
                      )}
                      {role === "executive" && (
                        <Button asChild size="sm" variant="outline">
                          <Link to="/executive/portfolios">
                            Compare Portfolios
                          </Link>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )
        }}
      </Load>
    </div>
  )
}
