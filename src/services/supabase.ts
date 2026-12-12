import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/types/database"

let client: SupabaseClient<Database> | undefined

export function getSupabaseClient(): SupabaseClient<Database> {
  if (client) return client

  const url = parseProjectUrl(import.meta.env.VITE_SUPABASE_URL?.trim())
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error(
      "Set VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to a Supabase publishable key.",
    )
  }

  client = createClient<Database>(url.origin, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })

  return client
}

function parseProjectUrl(value: string | undefined): URL {
  const message =
    "Set VITE_SUPABASE_URL in .env.local to the Supabase project origin (HTTPS, or HTTP on loopback)."

  let url: URL
  try {
    url = new URL(value ?? "")
  } catch {
    throw new Error(message)
  }

  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  const usesSupportedProtocol = url.protocol === "https:" || (loopback && url.protocol === "http:")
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
