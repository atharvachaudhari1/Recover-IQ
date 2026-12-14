import {
  createInvitationSupabaseClient,
  getSupabaseClient,
  projectUrl,
} from "./supabase"

export function workspaceMode() {
  const mode =
    import.meta.env.VITE_RIQ_MODE ??
    (import.meta.env.MODE === "development" ? "local" : undefined)
  if (
    mode === "local" ||
    mode === "hosted_synthetic" ||
    mode === "external_sandbox"
  ) {
    return mode
  }
  throw new Error("Configure a Recover-IQ workspace mode before signing in.")
}

export function workspaceClient() {
  validateWorkspaceProject()
  return getSupabaseClient()
}

export function invitationClient() {
  validateWorkspaceProject()
  return createInvitationSupabaseClient()
}

function validateWorkspaceProject() {
  const mode = workspaceMode()
  const project = projectUrl()
  if (
    mode === "local" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(project.hostname)
  ) {
    throw new Error(
      "Start the local Supabase demo and restart Vite to sign in.",
    )
  }
  if (
    mode !== "local" &&
    (project.protocol !== "https:" ||
      project.port ||
      !/^[a-z0-9]{20}\.supabase\.co$/.test(project.hostname))
  ) {
    throw new Error("Hosted modes require a dedicated HTTPS Supabase project.")
  }
}
