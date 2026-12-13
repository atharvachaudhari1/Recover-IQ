import { lazy, Suspense, useState } from "react"
import { Link } from "react-router"
import {
  CheckCircle2,
  MapPin,
  RefreshCw,
  UserCheck,
  XCircle,
} from "lucide-react"
import { Load, errorText, type Membership } from "@/components/Load"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, StatusNotice } from "@/components/common/StateFeedback"
import {
  RiskBandBadge,
  StatusPill,
} from "@/components/data/StatusBadge"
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
import { workspaceClient } from "@/services/workspace"
import {
  buildReadableRefs,
  formatDateTime,
  formatINR,
  formatLabel,
} from "@/utils/format"

const VisitMap = lazy(() => import("@/components/VisitMap"))

export function BranchAssignments({ member }: { member: Membership }) {
  const [revision, setRevision] = useState(0)
  const [filter, setFilter] = useState<"all" | "unassigned" | "assigned">("all")

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Branch Field Assignments
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor field-lane cases, agent workload capacity, and assign or
            reassign open cases.
          </p>
        </div>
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

      <Load
        key={revision}
        fetchData={async () => {
          const client = workspaceClient()
          const [casesRes, assignRes, perfRes] = await Promise.all([
            client
              .from("ranked_cases")
              .select("*")
              .eq("org_id", member.org_id)
              .eq("status", "open")
              .eq("lane", "field")
              .order("score", { ascending: false, nullsFirst: false })
              .order("dpd", { ascending: false }),
            client
              .from("assignments")
              .select("case_id,agent_id,effort,started_at")
              .eq("org_id", member.org_id)
              .is("ended_at", null),
            client.rpc("field_performance", { p_org: member.org_id }),
          ])
          if (casesRes.error) throw casesRes.error
          if (assignRes.error) throw assignRes.error
          if (perfRes.error) throw perfRes.error
          return {
            cases: casesRes.data,
            assignments: new Map(assignRes.data.map((a) => [a.case_id, a])),
            agents: perfRes.data,
            agentNames: new Map(perfRes.data.map((a) => [a.agent_id, a.alias])),
          }
        }}
      >
        {({ cases, assignments, agents, agentNames }) => {
          const refs = buildReadableRefs(
            cases.map((c) => c.id ?? "").filter(Boolean),
            "CASE",
          )
          const filtered = cases.filter((c) => {
            const has = c.id ? assignments.has(c.id) : false
            if (filter === "unassigned") return !has
            if (filter === "assigned") return has
            return true
          })

          return (
            <div className="space-y-6">
              {agents.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {agents.map((ag) => (
                    <Card key={ag.agent_id} className="border-border bg-card">
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-navy">
                            {ag.alias}
                          </span>
                          <StatusPill tone="info">
                            {ag.active_assignments} active
                          </StatusPill>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Accepted: {ag.visits} visits · {ag.calls} calls ·{" "}
                          {ag.notes} notes
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
                  <CardTitle className="text-base font-semibold">
                    Field-Lane Cases ({filtered.length})
                  </CardTitle>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["all", "All Field Cases"],
                        ["unassigned", "Needs Assignment"],
                        ["assigned", "Assigned"],
                      ] as const
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        type="button"
                        size="sm"
                        variant={filter === key ? "default" : "outline"}
                        aria-pressed={filter === key}
                        onClick={() => setFilter(key)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {filtered.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        icon={<UserCheck className="size-5" />}
                        title="No matching field cases"
                        description="Adjust the filter or check the general case queue for review-lane items."
                      />
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Case</TableHead>
                            <TableHead>DPD</TableHead>
                            <TableHead>Risk Priority</TableHead>
                            <TableHead className="text-right">
                              Opening Due
                            </TableHead>
                            <TableHead>Assigned Agent</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filtered.map((c) => {
                            const cid = c.id ?? ""
                            const active = assignments.get(cid)
                            return (
                              <TableRow key={cid}>
                                <TableCell>
                                  <RefChip
                                    id={cid}
                                    label={refs.get(cid)}
                                    showCopy={false}
                                  />
                                </TableCell>
                                <TableCell className="tabular-nums">
                                  {c.dpd} days
                                </TableCell>
                                <TableCell>
                                  <RiskBandBadge
                                    band={c.band}
                                    score={c.score}
                                  />
                                </TableCell>
                                <TableCell className="text-right font-medium tabular-nums">
                                  {formatINR(c.opening_due_minor)}
                                </TableCell>
                                <TableCell>
                                  {active ? (
                                    <StatusPill tone="success">
                                      {agentNames.get(active.agent_id) ??
                                        "Assigned Agent"}
                                    </StatusPill>
                                  ) : (
                                    <StatusPill tone="warning">
                                      Unassigned
                                    </StatusPill>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Button asChild size="sm" variant="outline">
                                    <Link to={`/${member.role}/cases/${cid}?section=operations`}>
                                      {active ? "Reassign / View" : "Assign"}
                                    </Link>
                                  </Button>
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )
        }}
      </Load>
    </div>
  )
}

export function BranchFieldVerification({ member }: { member: Membership }) {
  const [revision, setRevision] = useState(0)
  const [statusMsg, setStatusMsg] = useState("")
  const [errMsg, setErrMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<"unreviewed" | "all">("unreviewed")

  async function reviewVisit(
    activityId: string,
    choice: "confirmed" | "insufficient",
  ) {
    setBusy(true)
    setStatusMsg("")
    setErrMsg("")
    try {
      const { data, error } = await workspaceClient().rpc(
        "review_field_visit",
        {
          p_activity: activityId,
          p_outcome: choice,
        },
      )
      if (error) throw error
      if (data !== "recorded") throw new Error(formatLabel(data))
      setStatusMsg(
        choice === "confirmed"
          ? "Visit evidence confirmed."
          : "Visit marked as insufficient evidence.",
      )
      setRevision((r) => r + 1)
    } catch (e) {
      setErrMsg(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Field Visit &amp; GPS Verification
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Verify coarse device check-ins independently from manager
            confirmation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={filter === "unreviewed" ? "default" : "outline"}
            aria-pressed={filter === "unreviewed"}
            onClick={() => setFilter("unreviewed")}
          >
            Unreviewed Visits
          </Button>
          <Button
            type="button"
            size="sm"
            variant={filter === "all" ? "default" : "outline"}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All Visits
          </Button>
        </div>
      </div>

      <StatusNotice message={statusMsg} variant="info" />
      <StatusNotice message={errMsg} variant="error" />

      <Load
        key={revision}
        fetchData={async () => {
          const client = workspaceClient()
          const { data: items, error } = await client
            .from("activities")
            .select(
              "id,case_id,kind,language,original_words,observed_at,accepted_at,latitude_cell,longitude_cell,accuracy_m,redacted_at",
            )
            .eq("org_id", member.org_id)
            .eq("kind", "visit")
            .order("accepted_at", { ascending: false })
            .limit(60)
          if (error) throw error
          const ids = items.map((i) => i.id)
          if (!ids.length) {
            return { items, reviews: new Map<string, string>() }
          }
          const rev = await client
            .from("field_visit_reviews")
            .select("activity_id,outcome")
            .in("activity_id", ids)
          if (rev.error) throw rev.error
          return {
            items,
            reviews: new Map(rev.data.map((r) => [r.activity_id, r.outcome])),
          }
        }}
      >
        {({ items, reviews }) => {
          const visible = items.filter((i) =>
            filter === "unreviewed" ? !reviews.has(i.id) : true,
          )
          const refs = buildReadableRefs(
            items.map((i) => i.case_id),
            "CASE",
          )
          const mapPoints = visible.flatMap((i) =>
            i.latitude_cell !== null && i.longitude_cell !== null
              ? [
                  {
                    id: i.id,
                    latitude: i.latitude_cell,
                    longitude: i.longitude_cell,
                    confirmed: reviews.get(i.id) === "confirmed",
                  },
                ]
              : [],
          )

          return items.length === 0 ? (
            <EmptyState
              icon={<MapPin className="size-5" />}
              title="No field visits recorded"
              description="Accepted field visit check-ins from assigned agents will appear here for verification."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-semibold">
                      Coarse Check-In Locations ({mapPoints.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {mapPoints.length > 0 ? (
                      <Suspense
                        fallback={
                          <p className="text-sm text-muted-foreground">
                            Loading visit map…
                          </p>
                        }
                      >
                        <VisitMap observations={mapPoints} />
                      </Suspense>
                    ) : (
                      <p className="py-8 text-center text-sm text-muted-foreground">
                        No GPS coordinates attached to the filtered visits.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-3 lg:col-span-7">
                {visible.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="size-5 text-emerald-700" />}
                    title="All visits reviewed"
                    description="Switch to All Visits to inspect previously confirmed or insufficient records."
                  />
                ) : (
                  <ol className="space-y-3">
                    {visible.map((item) => {
                      const outcome = reviews.get(item.id)
                      return (
                        <li key={item.id}>
                          <Card>
                            <CardContent className="space-y-3 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    to={`/${member.role}/cases/${item.case_id}`}
                                    className="hover:underline"
                                  >
                                    <RefChip
                                      id={item.case_id}
                                      label={refs.get(item.case_id)}
                                      showCopy={false}
                                    />
                                  </Link>
                                  <StatusPill
                                    tone={
                                      outcome === "confirmed"
                                        ? "success"
                                        : outcome
                                          ? "danger"
                                          : "warning"
                                    }
                                  >
                                    {outcome === "confirmed"
                                      ? "Manager-confirmed evidence"
                                      : outcome
                                        ? "Evidence insufficient"
                                        : "Unreviewed device report"}
                                  </StatusPill>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  {formatLabel(item.language)}
                                </span>
                              </div>

                              <p className="rounded-md bg-secondary/50 p-3 text-sm whitespace-pre-wrap text-foreground">
                                {item.original_words}
                              </p>

                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span>
                                  Observed: {formatDateTime(item.observed_at)}
                                </span>
                                <span>
                                  Recorded: {formatDateTime(item.accepted_at)}
                                </span>
                                <span>
                                  {item.latitude_cell === null
                                    ? "Location unavailable"
                                    : `GPS cell ${item.latitude_cell}, ${item.longitude_cell} (±${item.accuracy_m} m)`}
                                </span>
                              </div>

                              {!item.redacted_at && !outcome && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={
                                      busy ||
                                      item.accuracy_m === null ||
                                      item.accuracy_m > 1000
                                    }
                                    onClick={() =>
                                      void reviewVisit(item.id, "confirmed")
                                    }
                                  >
                                    <CheckCircle2
                                      className="mr-1.5 size-3.5"
                                      aria-hidden="true"
                                    />
                                    Confirm visit evidence
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() =>
                                      void reviewVisit(item.id, "insufficient")
                                    }
                                  >
                                    <XCircle
                                      className="mr-1.5 size-3.5"
                                      aria-hidden="true"
                                    />
                                    Mark evidence insufficient
                                  </Button>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            </div>
          )
        }}
      </Load>
    </div>
  )
}
