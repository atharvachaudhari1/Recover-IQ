import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/types/database"

let client: SupabaseClient<Database> | undefined

export function getSupabaseClient(): SupabaseClient<Database> {
  return (client ??= createWorkspaceClient(true))
}

export function createInvitationSupabaseClient(): SupabaseClient<Database> {
  return createWorkspaceClient(false)
}

function createWorkspaceClient(persistSession: boolean) {
  const url = projectUrl()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error(
      "Set VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to a Supabase publishable key.",
    )
  }

  return createClient<Database>(url.origin, key, {
    auth: {
      autoRefreshToken: persistSession,
      detectSessionInUrl: false,
      persistSession,
      ...(persistSession ? {} : { storageKey: "riq-invitation" }),
    },
  })
}

export function projectUrl(): URL {
  const message =
    "Set VITE_SUPABASE_URL in .env.local to the Supabase project origin (HTTPS, or HTTP on loopback)."

  let url: URL
  try {
    url = new URL(import.meta.env.VITE_SUPABASE_URL?.trim() ?? "")
  } catch {
    throw new Error(message)
  }

  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  const usesSupportedProtocol =
    url.protocol === "https:" || (loopback && url.protocol === "http:")
  if (
    !usesSupportedProtocol ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(message)
  }

  return url
}
