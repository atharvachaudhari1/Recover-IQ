import { useEffect, useState, type ReactNode } from "react"

export type Membership = { id: string; org_id: string; role: string }
export const errorText = (e: unknown) =>
  e && typeof e === "object" && "message" in e
    ? String(e.message)
    : "Request failed."

export function Load<T>({
  fetchData,
  children,
}: {
  fetchData: () => Promise<T>
  children: (value: T) => ReactNode
}) {
  const [state, setState] = useState<{ data: T } | { error: string } | null>(
    null,
  )
  useEffect(() => {
    let active = true
    fetchData()
      .then((data) => active && setState({ data }))
      .catch((e) => active && setState({ error: errorText(e) }))
    return () => {
      active = false
    }
  }, [fetchData])
  if (!state) return <p role="status">Loading…</p>
  if ("error" in state) return <p role="alert">{state.error}</p>
  return children(state.data)
}
