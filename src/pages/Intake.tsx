import { useState } from "react"
import Papa from "papaparse"
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react"
import { Load, errorText, type Membership } from "@/components/Load"
import { RefChip } from "@/components/common/RefChip"
import { EmptyState, StatusNotice } from "@/components/common/StateFeedback"
import { StatusPill } from "@/components/data/StatusBadge"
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
import { workspaceClient } from "@/services/workspace"
import { formatDateTime, formatINR, formatLabel } from "@/utils/format"

const columns = [
  "account_ref",
  "borrower_ref",
  "dpd",
  "opening_due_minor",
  "currency",
  "source_version",
]

type Preview = { rows: Record<string, string>[]; digest: string; key: string }

function downloadSampleCsv() {
  const csv = [
    columns.join(","),
    "DEMO-ACC-101,DEMO-BRW-101,75,185000,INR,1",
    "DEMO-ACC-102,DEMO-BRW-102,18,42500,INR,1",
  ].join("\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "recover-iq-sample-intake.csv"
  link.click()
  URL.revokeObjectURL(url)
}

export function Intake({ member }: { member: Membership }) {
  const [preview, setPreview] = useState<Preview>()
  const [scope, setScope] = useState("")
  const [batch, setBatch] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [busy, setBusy] = useState(false)

  async function readFile(file?: File) {
    setPreview(undefined)
    setError("")
    setSuccess("")
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 1000000)
        throw new Error("Choose a CSV smaller than 1 MB.")
      const bytes = await file.arrayBuffer()
      const parsed = Papa.parse<Record<string, string>>(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
        {
          header: true,
          skipEmptyLines: "greedy",
          transformHeader: (h) => h.trim(),
        },
      )
      if (
        parsed.errors.some((e) => e.type !== "FieldMismatch") ||
        parsed.meta.fields?.length !== columns.length ||
        !columns.every((c) => parsed.meta.fields?.includes(c))
      )
        throw new Error("Invalid CSV format or column names.")
      if (parsed.data.length < 1 || parsed.data.length > 500)
        throw new Error("Choose 1 to 500 data rows.")
      for (const issue of parsed.errors)
        if (issue.row !== undefined) parsed.data[issue.row] = {}
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("")
      setPreview({ rows: parsed.data, digest, key: crypto.randomUUID() })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  async function commit() {
    if (!preview || !scope) return
    setBusy(true)
    setError("")
    setSuccess("")
    try {
      const [branch, portfolio] = scope.split("/")
      const { data, error } = await workspaceClient().rpc("import_cases", {
        p_org: member.org_id,
        p_branch: branch,
        p_portfolio: portfolio,
        p_key: preview.key,
        p_file_digest: preview.digest,
        p_rows: preview.rows,
      })
      if (error) throw error
      setBatch(data)
      setPreview(undefined)
      setSuccess("Batch imported and validated by PostgreSQL.")
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Case intake
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload synthetic overdue loan records (up to 500 rows / 1 MB).
            PostgreSQL enforces one canonical case per normalized account.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={downloadSampleCsv}>
          <Download className="mr-1.5 size-3.5" aria-hidden="true" />
          Download sample CSV
        </Button>
      </div>

      <StatusNotice message={success} variant="info" />
      <StatusNotice message={error} variant="error" />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              CSV Batch Upload &amp; Validation
            </CardTitle>
            <CardDescription className="text-xs">
              Required headers:{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] wrap-anywhere">
                {columns.join(", ")}
              </code>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="intake-scope">Branch and portfolio</Label>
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
                {(rows) => (
                  <NativeSelect
                    id="intake-scope"
                    disabled={busy}
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <option value="">Choose scope</option>
                    {rows.map((r) => (
                      <option
                        key={r.branch_id + r.portfolio_id}
                        value={r.branch_id + "/" + r.portfolio_id}
                      >
                        {r.branches?.code} / {r.portfolios?.code}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Load>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="intake-csv-file">CSV file</Label>
              <div
                className="rounded-lg border border-dashed border-input bg-secondary/30 p-4"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  if (busy) return
                  if (event.dataTransfer.files.length !== 1) {
                    setError("Choose one CSV file.")
                    return
                  }
                  void readFile(event.dataTransfer.files[0])
                }}
              >
                <input
                  id="intake-csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  disabled={busy}
                  className="block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-navy hover:file:bg-secondary"
                  onChange={(e) => void readFile(e.target.files?.[0])}
                />
                <p className="mt-2 text-xs text-muted-foreground">
                  Choose or drop a UTF-8 CSV. Maximum 500 rows and 1 MB. SHA-256 digest computed
                  locally before upload.
                </p>
              </div>
            </div>

            {preview && (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-navy">
                    Preview · {preview.rows.length} rows
                  </h2>
                  <Button
                    type="button"
                    disabled={busy || !scope}
                    onClick={commit}
                  >
                    <Upload className="mr-1.5 size-4" aria-hidden="true" />
                    {busy ? "Importing…" : "Import records"}
                  </Button>
                </div>
                <div className="overflow-x-auto rounded-md border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {columns.map((c) => (
                          <TableHead key={c} className="text-xs">
                            {c}
                          </TableHead>
                        ))}
                        <TableHead className="text-right text-xs">
                          Parsed INR
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.rows.slice(0, 20).map((row, i) => (
                        <TableRow key={i}>
                          {columns.map((c) => (
                            <TableCell
                              key={c}
                              className="font-mono text-xs tabular-nums"
                            >
                              {row[c] || (
                                <span className="text-destructive">Missing</span>
                              )}
                            </TableCell>
                          ))}
                          <TableCell className="text-right text-xs font-medium tabular-nums">
                            {formatINR(row.opening_due_minor)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  Showing the first 20 rows at most. PostgreSQL validates each
                  row on import.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Import history
            </CardTitle>
            <CardDescription className="text-xs">
              Select a batch to inspect per-row validation dispositions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Load
              key={batch}
              fetchData={async () => {
                const { data, error } = await workspaceClient()
                  .from("intake_batches")
                  .select("id,created_at,summary")
                  .eq("org_id", member.org_id)
                  .order("created_at", { ascending: false })
                  .limit(50)
                if (error) throw error
                return data
              }}
            >
              {(rows) =>
                rows.length ? (
                  <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
                    {rows.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setBatch(r.id)}
                          className={`w-full rounded-lg border p-3 text-left transition-colors ${
                            batch === r.id
                              ? "border-primary bg-accent/60"
                              : "border-border bg-card hover:bg-secondary/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <RefChip id={r.id} prefix="BATCH" showCopy={false} />
                            <span className="text-xs text-muted-foreground">
                              {formatDateTime(r.created_at)}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {Object.entries(r.summary ?? {}).map(([k, v]) => (
                              <StatusPill
                                key={k}
                                tone={
                                  k.includes("invalid") || k.includes("error")
                                    ? "danger"
                                    : k === "created"
                                      ? "success"
                                      : "neutral"
                                }
                              >
                                {k}: {String(v)}
                              </StatusPill>
                            ))}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<FileSpreadsheet className="size-5" />}
                    title="No imports yet"
                    description="Upload a CSV batch to create or update canonical recovery cases."
                  />
                )
              }
            </Load>
          </CardContent>
        </Card>
      </div>

      {batch && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold">
                Row results
              </CardTitle>
              <RefChip id={batch} prefix="BATCH" />
            </div>
          </CardHeader>
          <CardContent>
            <Load
              key={batch}
              fetchData={async () => {
                const { data, error } = await workspaceClient()
                  .from("intake_rows")
                  .select("row_no,disposition")
                  .eq("batch_id", batch)
                  .order("row_no")
                if (error) throw error
                return data
              }}
            >
              {(rows) => (
                <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {rows.map((r) => (
                    <li
                      key={r.row_no}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-secondary/20 px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-foreground">
                        Row {r.row_no} · {r.disposition}
                      </span>
                      <StatusPill
                        tone={
                          r.disposition === "created" ||
                          r.disposition === "updated"
                            ? "success"
                            : r.disposition === "invalid_fields" ||
                                r.disposition.includes("conflict")
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {r.disposition === "created" && (
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                        )}
                        {formatLabel(r.disposition)}
                      </StatusPill>
                    </li>
                  ))}
                </ol>
              )}
            </Load>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
