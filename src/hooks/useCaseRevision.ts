import { useEffect, useState } from "react"
import { workspaceClient } from "@/services/workspace"

export function useCaseRevision(caseId: string | undefined) {
  const [revision, setRevision] = useState<number | null>()
  useEffect(() => {
    if (!caseId) return
    let active = true
    let inFlight = false
    const client = workspaceClient()
    const check = async () => {
      if (inFlight || !navigator.onLine) return
      inFlight = true
      try {
        const { data, error } = await client
          .from("case_updates")
          .select("revision")
          .eq("case_id", caseId)
          .maybeSingle()
        if (active && !error) setRevision(data?.revision ?? null)
      } finally {
        inFlight = false
      }
    }
    const channel = client
      .channel("case-updates-" + caseId)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "case_updates",
          filter: "case_id=eq." + caseId,
        },
        () => void check(),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void check()
      })
    void check()
    // Periodic scope rechecks also clear a previously loaded case after revocation.
    const interval = window.setInterval(() => void check(), 5000)
    window.addEventListener("online", check)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener("online", check)
      void client.removeChannel(channel)
    }
  }, [caseId])
  return revision
}
