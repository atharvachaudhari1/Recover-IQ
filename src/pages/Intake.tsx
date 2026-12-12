import { useState } from "react"
import Papa from "papaparse"
import { workspaceClient } from "@/services/workspace"
import { Load, errorText, type Membership } from "@/components/Load"

const columns = [
  "account_ref",
  "borrower_ref",
  "dpd",
  "opening_due_minor",
  "currency",
  "source_version",
]
type Preview = { rows: Record<string, string>[]; digest: string; key: string }

export function Intake({ member }: { member: Membership }) {
  const [preview, setPreview] = useState<Preview>()
  const [scope, setScope] = useState("")
  const [batch, setBatch] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function readFile(file?: File) {
    setPreview(undefined)
    setError("")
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
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <h1>Case intake</h1>
      <label>
        Branch and portfolio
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
          {(rows) => (
            <select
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
            </select>
          )}
        </Load>
      </label>
      <label>
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void readFile(e.target.files?.[0])}
        />
      </label>
      <p>Required columns: {columns.join(", ")}</p>
      {preview && (
        <>
          <h2>Preview · {preview.rows.length} rows</h2>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 20).map((row, i) => (
                  <tr key={i}>
                    {columns.map((c) => (
                      <td key={c}>{row[c] || "Missing"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Showing the first 20 rows at most. PostgreSQL validates each row on
            import.
          </p>
          <button disabled={busy || !scope} onClick={commit}>
            Import records
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <h2>Import history</h2>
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
            <ul>
              {rows.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setBatch(r.id)}>
                    {new Date(r.created_at).toLocaleString()} ·{" "}
                    {r.id.slice(0, 8)}
                  </button>{" "}
                  {Object.entries(r.summary ?? {})
                    .map(([k, v]) => k + ": " + v)
                    .join(", ")}
                </li>
              ))}
            </ul>
          ) : (
            <p>No imports yet.</p>
          )
        }
      </Load>
      {batch && (
        <>
          <h2>Row results</h2>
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
              <ol>
                {rows.map((r) => (
                  <li key={r.row_no}>
                    Row {r.row_no} · {r.disposition}
                  </li>
                ))}
              </ol>
            )}
          </Load>
        </>
      )}
    </>
  )
}
