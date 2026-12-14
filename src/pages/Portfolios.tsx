import { useState } from "react"
import { Link } from "react-router"
import { Building2, RefreshCw } from "lucide-react"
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
import { Load, type Membership } from "@/components/Load"
import { ChartCard } from "@/components/data/ChartCard"
import { EmptyState } from "@/components/common/StateFeedback"
import { ModeBadge } from "@/components/data/StatusBadge"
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
import { formatINR, jsonObject } from "@/utils/format"

export function Portfolios({ member }: { member: Membership }) {
  const [revision, setRevision] = useState(0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Portfolios &amp; Branch Comparison
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare collections, outstanding balances, and recovery cost across
            authorized branch and portfolio pairs.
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
        fetchData={async () => {
          const client = workspaceClient()
          const { data: scopes, error } = await client
            .from("membership_scopes")
            .select("branch_id,portfolio_id,branches(code),portfolios(code)")
            .eq("membership_id", member.id)
          if (error) throw error
          const summaries = await Promise.all(
            scopes.map(async (s) => {
              const { data, error: rpcError } = await client.rpc(
                "operations_summary",
                {
                  p_org: member.org_id,
                  p_branch: s.branch_id,
                  p_portfolio: s.portfolio_id,
                },
              )
              if (rpcError) throw rpcError
              return {
                key: s.branch_id + "/" + s.portfolio_id,
                label: `${s.branches?.code ?? "Branch"} / ${s.portfolios?.code ?? "Portfolio"}`,
                summary: jsonObject(data),
              }
            }),
          )
          return summaries
        }}
      >
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState
              icon={<Building2 className="size-5" />}
              title="No authorized portfolio scopes"
              description="This executive membership has no granted branch/portfolio pairs."
            />
          ) : (
            <div className="space-y-6">
              <ChartCard
                title="Collected vs Opening Due by Scope (INR)"
                description="Derived directly from confirmed ledger postings and opening balances"
                empty={rows.every((r) => Number(r.summary.cases ?? 0) === 0)}
                emptyMessage="No cases recorded in any authorized scope."
                chart={
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={rows.map((r) => ({
                          scope: r.label,
                          openingInr:
                            Number(r.summary.opening_minor ?? 0) / 100,
                          collectedInr:
                            Number(r.summary.collected_minor ?? 0) / 100,
                        }))}
                        margin={{ top: 10, right: 16, left: 8, bottom: 4 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E2E8F0"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="scope"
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
                          dataKey="openingInr"
                          name="Opening Due (₹)"
                          fill="#0F2744"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          isAnimationActive={false}
                          dataKey="collectedInr"
                          name="Verified Collected (₹)"
                          fill="#0D9488"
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
                        <TableHead>Scope</TableHead>
                        <TableHead className="text-right">Cases</TableHead>
                        <TableHead className="text-right">Opening Due</TableHead>
                        <TableHead className="text-right">Collected</TableHead>
                        <TableHead className="text-right">Rate</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.key}>
                          <TableCell className="font-medium">
                            {r.label}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {String(r.summary.paid_cases ?? 0)} /{" "}
                            {String(r.summary.cases ?? 0)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(r.summary.opening_minor)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(r.summary.collected_minor)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {r.summary.collection_pct == null
                              ? "Unavailable"
                              : `${r.summary.collection_pct}%`}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                }
              />

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold">
                    Scope Breakdown
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Branch / Portfolio</TableHead>
                        <TableHead className="text-right">Total Cases</TableHead>
                        <TableHead className="text-right">Settled</TableHead>
                        <TableHead className="text-right">
                          Opening Due
                        </TableHead>
                        <TableHead className="text-right">
                          Net Collected
                        </TableHead>
                        <TableHead className="text-right">
                          Remaining
                        </TableHead>
                        <TableHead className="text-right">
                          Collection %
                        </TableHead>
                        <TableHead className="text-right">
                          Cost / Recovered
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={r.key}>
                          <TableCell className="font-semibold text-navy">
                            {r.label}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {String(r.summary.cases ?? 0)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {String(r.summary.paid_cases ?? 0)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(r.summary.opening_minor)}
                          </TableCell>
                          <TableCell className="text-right font-medium text-emerald-700 tabular-nums">
                            {formatINR(r.summary.collected_minor)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(r.summary.outstanding_minor)}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {r.summary.collection_pct == null
                              ? "Unavailable"
                              : `${r.summary.collection_pct}%`}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatINR(r.summary.cost_per_recovered_minor)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <div className="flex justify-end">
                <Button asChild variant="outline">
                  <Link to="/executive/cases">Open Case Directory</Link>
                </Button>
              </div>
            </div>
          )
        }
      </Load>
    </div>
  )
}
