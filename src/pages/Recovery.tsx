import { useCallback, useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router"
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  Filter,
  Search,
  Send,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react"
import { Load, errorText, type Membership } from "@/components/Load"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, StatusNotice } from "@/components/common/StateFeedback"
import { RoleOverview } from "@/components/dashboards/RoleOverview"
import {
  CaseStatusBadge,
  DecisionBadge,
  LaneBadge,
  RiskBandBadge,
  StatusPill,
} from "@/components/data/StatusBadge"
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
import { workspaceClient } from "@/services/workspace"
import type { Database, Json } from "@/types/database"
import {
  buildReadableRefs,
  formatDateTime,
  formatINR,
  formatLabel,
  formatMinutesAsTime,
  jsonObject,
} from "@/utils/format"
import { parsePolicyConfig } from "@/utils/policySchema"

type Ranked = Database["public"]["Views"]["ranked_cases"]["Row"]
type Policy = Database["public"]["Tables"]["policy_versions"]["Row"]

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

  const status = feedback ? (
    <StatusNotice message={feedback} variant={failed ? "error" : "info"} />
  ) : null

  return { busy, revision, run, status }
}

export function RankedQueue({
  member,
  showOverview = false,
}: {
  member: Membership
  showOverview?: boolean
}) {
  return (
    <div className="space-y-6">
      {showOverview && <RoleOverview member={member} />}

      {!showOverview && (
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            {member.role === "agent" ? "My Assigned Worklist" : "Case Queue"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {member.role === "agent"
              ? "Prioritized accounts currently assigned to your field profile."
              : "Priority-ranked overdue accounts across your authorized scopes."}
          </p>
        </div>
      )}

      <Load
        fetchData={async () => {
          const client = workspaceClient()
          const [rankedRes, dirRes] = await Promise.all([
            client
              .from("ranked_cases")
              .select("*")
              .eq("org_id", member.org_id)
              .eq("status", "open")
              .order("score", { ascending: false, nullsFirst: false })
              .order("dpd", { ascending: false, nullsFirst: false })
              .order("id"),
            client
              .from("case_directory")
              .select("id,due_minor,confirmed_net_minor")
              .eq("org_id", member.org_id)
              .eq("status", "open"),
          ])
          if (rankedRes.error) throw rankedRes.error
          if (dirRes.error) throw dirRes.error
          const balances = new Map(
            dirRes.data.map((d) => [
              d.id,
              {
                due_minor: d.due_minor,
                confirmed_net_minor: d.confirmed_net_minor,
              },
            ]),
          )
          return { rows: rankedRes.data, balances }
        }}
      >
        {({ rows, balances }) => (
          <QueueTable rows={rows} balances={balances} member={member} />
        )}
      </Load>
    </div>
  )
}

function QueueTable({
  rows,
  balances,
  member,
}: {
  rows: Ranked[]
  balances: Map<
    string,
    { due_minor: number | null; confirmed_net_minor: number }
  >
  member: Membership
}) {
  const [search, setSearch] = useState("")
  const [bandFilter, setBandFilter] = useState("all")
  const [laneFilter, setLaneFilter] = useState("all")
  const [page, setPage] = useState(1)
  const pageSize = 20
  const refMap = useMemo(
    () =>
      buildReadableRefs(
        rows.map((r) => r.id ?? "").filter(Boolean),
        "CASE",
      ),
    [rows],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (bandFilter !== "all" && (row.band ?? "unscored") !== bandFilter)
        return false
      if (laneFilter !== "all" && (row.lane ?? "unrouted") !== laneFilter)
        return false
      if (!q) return true
      const shortRef = (refMap.get(row.id ?? "") ?? "").toLowerCase()
      return (
        (row.id ?? "").toLowerCase().includes(q) ||
        shortRef.includes(q) ||
        String(row.dpd ?? "").includes(q)
      )
    })
  }, [rows, bandFilter, laneFilter, search, refMap])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const slice = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )

  return (
    <Card>
      <CardHeader className="space-y-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-navy">Cases</h2>
            <StatusPill tone="neutral">{filtered.length}</StatusPill>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Search cases"
                placeholder="Search ID or DPD…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="h-9 pl-8 text-xs"
              />
            </div>
            <div className="w-36">
              <NativeSelect
                aria-label="Filter by risk band"
                value={bandFilter}
                onChange={(e) => {
                  setBandFilter(e.target.value)
                  setPage(1)
                }}
                className="h-9 text-xs"
              >
                <option value="all">All risk bands</option>
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </NativeSelect>
            </div>
            <div className="w-40">
              <NativeSelect
                aria-label="Filter by recovery lane"
                value={laneFilter}
                onChange={(e) => {
                  setLaneFilter(e.target.value)
                  setPage(1)
                }}
                className="h-9 text-xs"
              >
                <option value="all">All lanes</option>
                <option value="field">Field Agent</option>
                <option value="manager_review">Manager Review</option>
                <option value="digital">Digital Self-Cure</option>
              </NativeSelect>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {!rows.length ? (
          <div className="p-6">
            <EmptyState
              icon={<Filter className="size-5" />}
              title="No authorized cases"
              description={
                member.role === "agent"
                  ? "No overdue accounts are currently assigned to you."
                  : "Import cases or switch scope to view active recovery accounts."
              }
            />
          </div>
        ) : !filtered.length ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="size-5" />}
              title="No matching cases"
              description="Clear your search text or reset the risk/lane filters."
              action={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("")
                    setBandFilter("all")
                    setLaneFilter("all")
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-secondary/40">
                    <TableHead>Case Reference</TableHead>
                    <TableHead>
                      <span className="inline-flex items-center gap-1">
                        Priority Score
                        <ArrowUpDown className="size-3" aria-hidden="true" />
                      </span>
                    </TableHead>
                    <TableHead>Recovery Lane</TableHead>
                    <TableHead className="text-right">DPD</TableHead>
                    <TableHead>Default Flag</TableHead>
                    <TableHead className="text-right">Opening Due</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slice.map((row) => {
                    const id = row.id ?? ""
                    const bal = balances.get(id)
                    const label = refMap.get(id)
                    return (
                      <TableRow key={id} className="hover:bg-secondary/30">
                        <TableCell>
                          <Link
                            to={`/${member.role}/cases/${id}`}
                            data-case-id={id}
                            className="inline-flex items-center gap-2 font-medium text-primary hover:underline"
                          >
                            <RefChip id={id} label={label} showCopy={false} />
                          </Link>
                        </TableCell>
                        <TableCell>
                          <RiskBandBadge band={row.band} score={row.score} />
                        </TableCell>
                        <TableCell>
                          <LaneBadge lane={row.lane} />
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {row.dpd} days
                        </TableCell>
                        <TableCell>
                          {row.defaulted === true ? (
                            <StatusPill tone="danger">Defaulted</StatusPill>
                          ) : row.defaulted === false ? (
                            <StatusPill tone="neutral">Below rule</StatusPill>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Awaiting EMI data
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatINR(row.opening_due_minor)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-navy tabular-nums">
                          {formatINR(bal?.due_minor)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/${member.role}/cases/${id}`}>Open</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-border md:hidden">
              {slice.map((row) => {
                const id = row.id ?? ""
                const bal = balances.get(id)
                const label = refMap.get(id)
                return (
                  <li key={id} className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/${member.role}/cases/${id}`}
                        data-case-id={id}
                        className="hover:underline"
                      >
                        <RefChip id={id} label={label} showCopy={false} />
                      </Link>
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {row.dpd} days overdue
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <RiskBandBadge band={row.band} score={row.score} />
                      <LaneBadge lane={row.lane} />
                      <CaseStatusBadge status={row.status ?? "open"} />
                    </div>
                    <div className="flex items-center justify-between pt-1 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground">
                          Remaining:{" "}
                        </span>
                        <strong className="text-navy tabular-nums">
                          {formatINR(bal?.due_minor)}
                        </strong>
                      </div>
                      <Button asChild size="sm">
                        <Link to={`/${member.role}/cases/${id}`}>
                          Open case
                        </Link>
                      </Button>
                    </div>
                    {member.role === "agent" && (
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm" className="min-h-9">
                          <Link to={`/agent/cases/${id}/visit`}>Visit check-in</Link>
                        </Button>
                        <Button asChild variant="outline" size="sm" className="min-h-9">
                          <Link to={`/agent/cases/${id}/notes`}>Capture note</Link>
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Page {currentPage} of {totalPages} ({filtered.length} cases)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

export function CaseRecovery({
  member,
  caseId,
  scopeRevision,
  section = "all",
}: {
  member: Membership
  caseId: string
  scopeRevision?: number | null
  section?: "all" | "risk" | "operations"
}) {
  const command = useCommand()
  const manager = member.role === "l1" || member.role === "l2"
  const loadCase = useCallback(async () => {
    const { data, error } = await workspaceClient()
      .from("ranked_cases")
      .select("*")
      .eq("org_id", member.org_id)
      .eq("id", caseId)
      .maybeSingle()
    if (error) throw error
    return data
  }, [caseId, member.org_id])

  return (
    <div className="space-y-6">
      {command.status}
      <Load
        revision={`${scopeRevision}:${command.revision}`}
        fetchData={loadCase}
        retainOnRefresh
      >
        {(row) =>
          row && (
            <div className="space-y-6">
              {(section === "all" || section === "risk") && (
                <Assessment row={row} />
              )}
              {(section === "all" || section === "operations") && (
                <div className="grid gap-6 lg:grid-cols-2">
                  {manager && (
                    <Allocation
                      member={member}
                      row={row}
                      override={member.role === "l1"}
                      command={command}
                    />
                  )}
                  {(manager || member.role === "agent") && (
                    <Firewall row={row} command={command} />
                  )}
                </div>
              )}
            </div>
          )
        }
      </Load>
    </div>
  )
}

function Assessment({ row }: { row: Ranked }) {
  const scorePct = Math.max(0, Math.min(100, row.score ?? 0))

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold">
              Risk assessment
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              Rule-based recovery priority
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RiskBandBadge band={row.band} score={row.score} />
            <LaneBadge lane={row.lane} />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {row.score === null ? (
          <p className="text-sm text-muted-foreground">
            No currently effective assessment.
          </p>
        ) : (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-navy tabular-nums">
                Priority Score: {row.score}/100
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                Default classification:{" "}
                <strong className="text-foreground">
                  {row.defaulted === null
                    ? "awaiting evidence"
                    : row.defaulted
                      ? "threshold met"
                      : "below threshold"}
                </strong>
              </span>
            </div>
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
              role="progressbar"
              aria-valuenow={scorePct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Recovery priority score"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  row.band === "high"
                    ? "bg-destructive"
                    : row.band === "medium"
                      ? "bg-amber-500"
                      : "bg-emerald-600"
                }`}
                style={{ width: `${scorePct}%` }}
              />
            </div>
          </div>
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
              <ul className="space-y-2.5">
                {history.map((item) => {
                  const current = item.id === row.assessment_id
                  return (
                    <li
                      key={item.id}
                      className="rounded-lg border border-border bg-card p-3.5"
                    >
                      <details open={current}>
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm font-medium text-foreground">
                          <span className="flex items-center gap-2 tabular-nums">
                            <span className="font-semibold text-navy">
                              {item.score}/100
                            </span>
                            <StatusPill tone={current ? "info" : "neutral"}>
                              {current ? "Current" : "Historical"}
                            </StatusPill>
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatDateTime(item.scored_at)}
                          </span>
                        </summary>

                        <div className="mt-3 space-y-3 border-t border-border pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                              Policy{" "}
                              <RefChip
                                id={item.policy_id}
                                prefix="POL"
                                showCopy={false}
                              />
                            </span>
                            <span>{formatLabel(item.default_reason)}</span>
                          </div>

                          <dl className="grid gap-2 sm:grid-cols-2">
                            {Object.entries(jsonObject(item.factors)).map(
                              ([key, factor]) => {
                                const ev = jsonObject(factor)
                                const points = Number(ev.points ?? 0)
                                const delta = Number(ev.delta ?? 0)
                                const available = ev.evidence === "available"
                                return (
                                  <div
                                    key={key}
                                    className="rounded-md border border-border bg-secondary/25 p-2.5"
                                  >
                                    <dt className="text-xs font-semibold text-foreground">
                                      {formatLabel(key)}
                                    </dt>
                                    <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                      <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                                        {points.toFixed(1)} pts
                                      </span>
                                      <span>{formatLabel(ev.evidence)}</span>
                                      <span
                                        className={`tabular-nums ${
                                          !available
                                            ? "text-muted-foreground"
                                            : delta > 0
                                              ? "font-medium text-destructive"
                                              : delta < 0
                                                ? "font-medium text-emerald-700"
                                                : ""
                                        }`}
                                      >
                                        {delta >= 0 ? `+${delta}` : delta} vs
                                        neutral
                                      </span>
                                    </dd>
                                  </div>
                                )
                              },
                            )}
                          </dl>
                        </div>
                      </details>
                    </li>
                  )
                })}
              </ul>
            )
          }
        </Load>
      </CardContent>
    </Card>
  )
}

type Command = ReturnType<typeof useCommand>

function Allocation({
  member,
  row,
  override,
  command,
}: {
  member: Membership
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
      return "Assignment · " + String(jsonObject(data).outcome ?? "").replaceAll("_", " ")
    })
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Users className="size-4 text-primary" aria-hidden="true" />
          <span>Agent allocation</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Ranked by PIN, DPD fit, verified performance, and free capacity.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Load
          fetchData={async () => {
            const client = workspaceClient()
            const [candRes, perfRes] = await Promise.all([
              client.rpc("allocation_candidates", { p_case: row.id! }),
              client.rpc("field_performance", { p_org: member.org_id }),
            ])
            if (candRes.error) throw candRes.error
            const aliasMap = new Map<string, string>()
            if (!perfRes.error && perfRes.data) {
              for (const ag of perfRes.data) aliasMap.set(ag.agent_id, ag.alias)
            }
            for (const c of candRes.data) aliasMap.set(c.agent_id, c.alias)
            return { candidates: candRes.data, aliasMap }
          }}
        >
          {({ candidates, aliasMap }) => (
            <div className="space-y-4">
              {candidates.length === 0 ? (
                <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No qualified agents in the current scope.
                </p>
              ) : (
                <ol className="space-y-2.5">
                  {candidates.map((candidate, idx) => (
                    <li
                      key={candidate.agent_id}
                      className="rounded-lg border border-border bg-card p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {idx === 0 && (
                            <StatusPill tone="info">Top Match</StatusPill>
                          )}
                          <strong className="text-sm text-navy">
                            {candidate.alias}
                          </strong>
                        </div>
                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                          Score {Number(candidate.ranking).toFixed(2)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          Workload: {candidate.workload}/{candidate.capacity}{" "}
                          effort pts
                        </span>
                        <span>
                          Loc: {formatLabel(jsonObject(candidate.reasons).location)}{" "}
                          · Perf:{" "}
                          {formatLabel(jsonObject(candidate.reasons).performance)}
                        </span>
                      </div>
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs font-medium text-primary">
                          Ranking factors
                        </summary>
                        <dl className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                          {Object.entries(jsonObject(candidate.reasons))
                            .filter(([key]) => key.endsWith("_factor"))
                            .map(([key, value]) => (
                              <div
                                key={key}
                                className="flex justify-between rounded bg-secondary/40 px-2 py-1"
                              >
                                <dt className="text-muted-foreground">
                                  {formatLabel(key)}
                                </dt>
                                <dd className="font-medium tabular-nums">
                                  {String(value)}
                                </dd>
                              </div>
                            ))}
                        </dl>
                      </details>
                    </li>
                  ))}
                </ol>
              )}

              <Button
                type="button"
                disabled={command.busy}
                onClick={() => assign()}
                className="w-full sm:w-auto"
              >
                <UserCheck className="mr-1.5 size-4" aria-hidden="true" />
                Assign recommended agent
              </Button>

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
                  className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3.5"
                >
                  <p className="text-xs font-semibold text-navy uppercase">
                    L1 Manager Override
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="override-agent">Override candidate</Label>
                    <NativeSelect id="override-agent" name="agent" required>
                      {candidates.map((candidate) => (
                        <option
                          key={candidate.agent_id}
                          value={candidate.agent_id}
                        >
                          {candidate.alias}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="override-reason">Override reason</Label>
                    <Input
                      id="override-reason"
                      name="reason"
                      minLength={5}
                      maxLength={240}
                      placeholder="Explain operational reason for override…"
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={command.busy}
                  >
                    Assign with override
                  </Button>
                </form>
              )}

              <div className="space-y-2 border-t border-border pt-3">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase">
                  Assignment history
                </h3>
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
                      <ul className="space-y-1.5">
                        {items.map((item) => (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <StatusPill
                                tone={item.ended_at ? "neutral" : "success"}
                              >
                                {item.ended_at ? "Ended" : "Active"}
                              </StatusPill>
                              <span className="font-semibold text-foreground">
                                {aliasMap.get(item.agent_id) ?? "Scoped Agent"}
                              </span>
                              <span className="text-muted-foreground">
                                ({item.effort} effort)
                              </span>
                            </div>
                            <span className="text-muted-foreground">
                              {formatDateTime(item.started_at)} ·{" "}
                              {item.override_reason ?? formatLabel(item.reason)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No assignments recorded.
                      </p>
                    )
                  }
                </Load>
              </div>
            </div>
          )}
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
              <Alert className="border-amber-200 bg-amber-50 text-amber-950">
                <AlertTriangle className="size-4 text-amber-700" />
                <AlertTitle className="text-xs font-semibold">
                  Needs manager review
                </AlertTitle>
                <AlertDescription className="text-xs">
                  {items.map((item) => formatLabel(item.reason)).join(", ")}
                </AlertDescription>
              </Alert>
            )
          }
        </Load>
      </CardContent>
    </Card>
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
      const result = jsonObject(data)
      return `${formatLabel(result.decision)} · ${formatLabel(result.reason)}`
    })
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Shield className="size-4 text-primary" aria-hidden="true" />
          <span>Compliance Firewall</span>
        </CardTitle>
        <CardDescription className="text-xs">
          Synthetic policy · simulated outreach · blocks violations before
          dispatch.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <form
          onSubmit={submit}
          className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3.5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firewall-channel">Channel</Label>
              <NativeSelect id="firewall-channel" name="channel">
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="call">Call</option>
                <option value="visit">Visit</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="firewall-template">Template revision</Label>
              <Input
                id="firewall-template"
                name="template"
                placeholder="demo-v1"
                pattern="demo-v[1-9][0-9]{0,5}"
                required
              />
            </div>
          </div>
          <Button
            type="submit"
            disabled={command.busy}
            className="w-full sm:w-auto"
          >
            <Send className="mr-1.5 size-3.5" aria-hidden="true" />
            Evaluate repayment reminder
          </Button>
        </form>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase">
            Policy Decision &amp; Outbox Log
          </h3>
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
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-md border border-border bg-card p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold uppercase text-navy">
                            {item.channel}
                          </span>
                          <DecisionBadge decision={item.decision} />
                        </div>
                        <span className="text-muted-foreground">
                          {formatLabel(item.reason)}
                        </span>
                      </div>
                      {item.outbox_jobs && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2 text-[11px] text-muted-foreground">
                          <StatusPill tone="neutral">
                            Job: {formatLabel(item.outbox_jobs.state)}
                          </StatusPill>
                          {item.outbox_jobs.reason && (
                            <span>{formatLabel(item.outbox_jobs.reason)}</span>
                          )}
                          {item.outbox_jobs.transport && (
                            <StatusPill tone="neutral">
                              {formatLabel(item.outbox_jobs.transport)}
                            </StatusPill>
                          )}
                          {item.outbox_jobs.delivery_status && (
                            <StatusPill tone="neutral">
                              {formatLabel(item.outbox_jobs.delivery_status)}
                            </StatusPill>
                          )}
                          {item.outbox_jobs.reason && (
                            <span>
                              {item.outbox_jobs.reason.replaceAll("_", " ")}
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No decisions recorded.
                </p>
              )
            }
          </Load>
        </div>
      </CardContent>
    </Card>
  )
}

export function Policies({ member }: { member: Membership }) {
  const command = useCommand()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Synthetic policies
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Local demonstration settings require independent L1 approval. Policy
          revisions are immutable once activated.
        </p>
      </div>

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
            <div className="space-y-6">
              {scopes.map((scope) => {
                const versions = policies.filter(
                  (policy) =>
                    policy.branch_id === scope.branch_id &&
                    policy.portfolio_id === scope.portfolio_id,
                )
                const active = versions.find((p) => p.state === "active")
                const activeParsed = active
                  ? parsePolicyConfig(active.config)
                  : null
                const refMap = buildReadableRefs(
                  versions.map((v) => v.id),
                  "POL",
                )

                return (
                  <section
                    key={scope.branch_id + scope.portfolio_id}
                    className="rounded-xl border border-border bg-card p-5 shadow-xs"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                      <h2 className="text-lg font-semibold text-navy">
                        {scope.branches?.code} / {scope.portfolios?.code}
                      </h2>
                      {activeParsed && (
                        <div className="flex flex-wrap gap-2 text-xs">
                          <StatusPill tone="success">
                            <CheckCircle2
                              className="size-3"
                              aria-hidden="true"
                            />
                            Active Policy
                          </StatusPill>
                          <StatusPill tone="neutral">
                            Window:{" "}
                            {formatMinutesAsTime(activeParsed.start_minute)}–
                            {formatMinutesAsTime(activeParsed.end_minute)}{" "}
                            {activeParsed.timezone}
                          </StatusPill>
                          <StatusPill tone="neutral">
                            Caps: {activeParsed.channel_cap}/ch ·{" "}
                            {activeParsed.global_cap} total
                          </StatusPill>
                        </div>
                      )}
                    </div>

                    <div className="mb-5">
                      <PolicyProposal
                        command={command}
                        member={member}
                        branch={scope.branch_id}
                        portfolio={scope.portfolio_id}
                        active={active}
                      />
                    </div>

                    {versions.length ? (
                      <ul className="space-y-3">
                        {versions.map((policy) => {
                          const parsed = parsePolicyConfig(policy.config)
                          return (
                            <li
                              key={policy.id}
                              data-policy-id={policy.id}
                              className="rounded-lg border border-border bg-secondary/20 p-4"
                            >
                              <details open={policy.state === "proposed"}>
                                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <StatusPill
                                      tone={
                                        policy.state === "active"
                                          ? "success"
                                          : policy.state === "proposed"
                                            ? "warning"
                                            : "neutral"
                                      }
                                    >
                                      {formatLabel(policy.state)}
                                    </StatusPill>
                                    <RefChip
                                      id={policy.id}
                                      label={refMap.get(policy.id)}
                                      showCopy={false}
                                    />
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    Expires {formatDateTime(policy.expires_at)}
                                  </span>
                                </summary>

                                <div className="mt-3 space-y-3 border-t border-border pt-3">
                                  <RefChip id={policy.id} prefix="POL" label={refMap.get(policy.id)} />
                                  <div className="grid gap-2 text-xs sm:grid-cols-3">
                                    <div className="rounded bg-card p-2.5">
                                      <span className="text-muted-foreground">
                                        Risk Cutoffs:
                                      </span>{" "}
                                      <strong>
                                        Med ≥{parsed.medium} · High ≥
                                        {parsed.high}
                                      </strong>
                                    </div>
                                    <div className="rounded bg-card p-2.5">
                                      <span className="text-muted-foreground">
                                        Default Rule:
                                      </span>{" "}
                                      <strong>
                                        {parsed.default_mode} (
                                        {parsed.default_count} EMIs /{" "}
                                        {formatINR(parsed.default_amount)})
                                      </strong>
                                    </div>
                                    <div className="rounded bg-card p-2.5">
                                      <span className="text-muted-foreground">
                                        Proposer:
                                      </span>{" "}
                                      <RefChip
                                        id={policy.proposed_by}
                                        prefix="USR"
                                        showCopy={false}
                                      />
                                    </div>
                                  </div>

                                  <details>
                                    <summary className="cursor-pointer text-xs font-medium text-primary">
                                      View raw policy JSON
                                    </summary>
                                    <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-xs">
                                      {JSON.stringify(policy.config, null, 2)}
                                    </pre>
                                  </details>
                                </div>
                              </details>

                              {policy.state === "proposed" &&
                                policy.proposed_by !== member.id && (
                                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                                    <span className="text-xs font-medium text-amber-800">
                                      Peer L1 review required before activation
                                    </span>
                                    <Button
                                      type="button"
                                      size="sm"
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
                                            String(
                                              jsonObject(data).outcome ?? "",
                                            ).replaceAll("_", " ")
                                          )
                                        })
                                      }
                                    >
                                      Approve policy
                                    </Button>
                                  </div>
                                )}
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No policies for this scope.
                      </p>
                    )}
                  </section>
                )
              })}
            </div>
          ) : (
            <EmptyState
              title="No authorized policy scopes"
              description="Your L1 membership has no granted branch/portfolio scopes."
            />
          )
        }
      </Load>
    </div>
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
  const [configText, setConfigText] = useState(() =>
    active ? JSON.stringify(active.config, null, 2) : "{}",
  )

  return (
    <details className="rounded-lg border border-border bg-card p-4">
      <summary className="cursor-pointer text-sm font-semibold text-primary">
        Propose revision
      </summary>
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
        className="mt-4 space-y-4"
      >
        <PolicyConfigEditor
          name="config"
          labelText="Policy configuration JSON"
          value={configText}
          onChange={setConfigText}
        />
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor={`policy-expires-${branch}-${portfolio}`}>
            Expires (local time)
          </Label>
          <Input
            id={`policy-expires-${branch}-${portfolio}`}
            type="datetime-local"
            name="expires"
            required
          />
        </div>
        <Button type="submit" disabled={command.busy}>
          Submit policy proposal
        </Button>
      </form>
    </details>
  )
}

export function Audit({ member }: { member: Membership }) {
  const command = useCommand()
  const [actionFilter, setActionFilter] = useState("all")

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Audit trail
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tamper-evident SHA-256 hash chain verification and organization-scoped
          operational ledger.
        </p>
      </div>

      {command.status}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <ShieldCheck
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <span>Local Hash-Chain Verification</span>
            </CardTitle>
            <CardDescription className="text-xs">
              Recomputes every canonical SHA-256 link against the serialized
              tenant head.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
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
                  const result = jsonObject(data)
                  return result.valid === true
                    ? `Chain valid · ${result.events} events`
                    : `Chain verification failed · first invalid sequence ${String(result.first_invalid_sequence ?? "Unknown")}`
                })
              }
            >
              Verify audit chain
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Compare an externally verified checkpoint
            </CardTitle>
            <CardDescription className="text-xs">
              Verify an independently signed Ed25519 manifest sequence and
              head hash against the database prefix.
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                  const result = jsonObject(data)
                  return result.prefix_matches === true &&
                    jsonObject(result.chain).valid === true
                    ? "Checkpoint prefix matches the verified local chain."
                    : "Checkpoint or local chain verification failed."
                })
              }}
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="checkpoint-seq">Checkpoint sequence</Label>
                  <Input
                    id="checkpoint-seq"
                    type="number"
                    name="sequence"
                    min="0"
                    max="9007199254740991"
                    step="1"
                    required
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="checkpoint-hash">Checkpoint SHA-256</Label>
                  <Input
                    id="checkpoint-hash"
                    name="hash"
                    pattern="[0-9a-f]{64}"
                    minLength={64}
                    maxLength={64}
                    placeholder="64-character lowercase hex digest"
                    className="font-mono text-xs"
                    required
                  />
                </div>
              </div>
              <Button type="submit" variant="outline" disabled={command.busy}>
                Compare checkpoint prefix
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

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
        {(events) => {
          const actions = [...new Set(events.map((e) => e.action))]
          const visible =
            actionFilter === "all"
              ? events
              : events.filter((e) => e.action === actionFilter)

          return (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
                <CardTitle className="text-base font-semibold">
                  Recent Audit Events ({visible.length})
                </CardTitle>
                <div className="w-48">
                  <NativeSelect
                    aria-label="Filter by audit action"
                    value={actionFilter}
                    onChange={(e) => setActionFilter(e.target.value)}
                    className="h-9 text-xs"
                  >
                    <option value="all">All actions</option>
                    {actions.map((a) => (
                      <option key={a} value={a}>
                        {formatLabel(a)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {visible.length ? (
                  <ol className="divide-y divide-border">
                    {visible.map((event) => (
                      <li key={event.seq} className="p-4">
                        <details>
                          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-navy tabular-nums">
                                #{event.seq}
                              </span>
                              <StatusPill tone="info">
                                {formatLabel(event.action)}
                              </StatusPill>
                              <span className="font-medium text-foreground">
                                {formatLabel(event.outcome)}
                              </span>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {formatDateTime(event.occurred_at)}
                            </span>
                          </summary>
                          <div className="mt-3 space-y-1.5 rounded-md border border-border bg-secondary/30 p-3 text-xs">
                            <div className="flex flex-wrap gap-3 text-muted-foreground">
                              <span>
                                Actor:{" "}
                                {event.actor_id ? (
                                  <RefChip
                                    id={event.actor_id}
                                    prefix="USR"
                                    showCopy={false}
                                  />
                                ) : (
                                  "System"
                                )}
                              </span>
                              <span>
                                Policy:{" "}
                                {event.policy_id ? (
                                  <RefChip
                                    id={event.policy_id}
                                    prefix="POL"
                                    showCopy={false}
                                  />
                                ) : (
                                  "N/A"
                                )}
                              </span>
                            </div>
                            <p className="break-all font-mono text-[11px] text-muted-foreground">
                              Prev: {event.prev_hash}
                            </p>
                            <p className="break-all font-mono text-[11px] text-foreground">
                              SHA-256: {event.hash}
                            </p>
                          </div>
                        </details>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="p-6">
                    <EmptyState
                      title="No visible audit events"
                      description="Operational actions will append tamper-evident records here."
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )
        }}
      </Load>
    </div>
  )
}
