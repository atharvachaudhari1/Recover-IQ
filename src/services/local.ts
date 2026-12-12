import { getSupabaseClient } from "./supabase"

export function localClient() {
  const url = import.meta.env.VITE_SUPABASE_URL
  if (
    !url ||
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
  ) {
    throw new Error(
      "Start the local Supabase demo and restart Vite to sign in.",
    )
  }
  return getSupabaseClient()
}
