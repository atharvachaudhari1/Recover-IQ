import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"
import { email, options } from "./local-demo.mjs"
import { hostedDemoCredentialsPath } from "./hosted-demo-credentials.mjs"

export function hostedDemo(project) {
  if (!/^[a-z0-9]{20}$/.test(project ?? ""))
    throw Error("Use a Supabase project ref.")
  const config = parseEnv(readFileSync(".env.hosted.local", "utf8"))
  const origin = "https://" + project + ".supabase.co"
  const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
  if (
    config.VITE_RIQ_MODE !== "hosted_synthetic" ||
    config.VITE_SUPABASE_URL !== origin ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")
  )
    throw Error("The hosted frontend profile does not match the target.")
  const { passwords } = JSON.parse(
    readFileSync(hostedDemoCredentialsPath(project), "utf8"),
  )
  function password(org, role) {
    const value = passwords?.[email(org, role)]
    if (typeof value !== "string" || value.length < 24)
      throw Error("A private demo credential is missing.")
    return value
  }
  const create = () => createClient(origin, key, options)
  async function login(org, role) {
    const client = create()
    const { data, error } = await client.auth.signInWithPassword({
      email: email(org, role),
      password: password(org, role),
    })
    if (error || !data.session || !data.user)
      throw Error("Hosted sign-in failed for " + org + " " + role + ".")
    return client
  }
  return { origin, password, create, login }
}

export function hostedWorker(project) {
  if (!/^[a-z0-9]{20}$/.test(project ?? ""))
    throw Error("Use a Supabase project ref.")
  const origin =
    "https://" + project + ".supabase.co/functions/v1/delivery-worker"
  const filename =
    process.env.RIQ_WORKER_ENV_FILE || "secrets/supabase-phase10-worker.env"
  const config = parseEnv(readFileSync(filename, "utf8"))
  const token = config.RIQ_WORKER_SECRET
  if (config.RIQ_MODE !== "hosted_synthetic" || !token || token.length < 32)
    throw Error("A hosted synthetic worker secret is required.")
  return async (route, body, authorized = true) => {
    return fetch(origin + route, {
      method: "POST",
      headers: authorized
        ? {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          }
        : {},
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
      redirect: "error",
    })
  }
}
