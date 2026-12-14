import { useEffect, useState, type ReactNode } from "react"
import { AlertCircle, RefreshCw } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"

export type Membership = {
  id: string
  org_id: string
  role: string
  org_name?: string
}

export const errorText = (e: unknown) =>
  e && typeof e === "object" && "message" in e
    ? String(e.message)
    : "Request failed."

export function Load<T>({
  fetchData,
  loadingFallback,
  revision,
  retainOnRefresh = false,
  children,
}: {
  fetchData: () => Promise<T>
  loadingFallback?: ReactNode
  revision?: number | string | null
  retainOnRefresh?: boolean
  children: (value: T) => ReactNode
}) {
  const [state, setState] = useState<{ data: T } | { error: string } | null>(
    null,
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (!retainOnRefresh) setState(null)
    fetchData()
      .then((data) => active && setState({ data }))
      .catch((e) => active && setState({ error: errorText(e) }))
    return () => {
      active = false
    }
  }, [fetchData, attempt, revision, retainOnRefresh])

  if (!state) {
    return loadingFallback ? (
      <div role="status" aria-label="Loading">
        {loadingFallback}
      </div>
    ) : (
      <div
        role="status"
        aria-label="Loading"
        className="space-y-3 rounded-lg border border-border bg-card p-5"
      >
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if ("error" in state) {
    return (
      <Alert variant="destructive" role="alert" className="my-3">
        <AlertCircle className="size-4" />
        <AlertTitle>Unable to load data</AlertTitle>
        <AlertDescription className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <span>{state.error}</span>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 bg-card px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </button>
        </AlertDescription>
      </Alert>
    )
  }

  return children(state.data)
}
