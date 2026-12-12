import { execFileSync, execSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"

const scratch = process.env.RIQ_LOCAL_SCRATCH === "1"
export const databaseContainer =
  "supabase_db_" + (scratch ? "recover-iq-phase5-scratch" : "recover-iq-phase4")

export function runtime() {
  const output = execSync("npx --no-install supabase status -o env", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
  const vars = Object.fromEntries(
    [...output.matchAll(/^([A-Z_]+)="?([^"\r\n]+)"?$/gm)].map((m) => [
      m[1],
      m[2],
    ]),
  )
  const url = vars.API_URL
  const port = scratch ? 55431 : 55321
  if (url !== "http://127.0.0.1:" + port && url !== "http://localhost:" + port)
    throw Error("Expected Recover-IQ local port " + port + ".")
  if (!vars.PUBLISHABLE_KEY || !vars.SERVICE_ROLE_KEY)
    throw Error("Missing local CLI key variables.")
  return { url, key: vars.PUBLISHABLE_KEY, admin: vars.SERVICE_ROLE_KEY }
}
export function db(sql) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      databaseContainer,
      "psql",
      "-X",
      "-qAt",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: sql, encoding: "utf8" },
  ).trim()
}
export const id = (label) =>
  createHash("sha256")
    .update("recover-iq/demo/" + label)
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
export const email = (org, role) => org + "." + role + "@example.test"
export const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
}
export async function login(config, org, role) {
  const client = createClient(config.url, config.key, options)
  const { error } = await client.auth.signInWithPassword({
    email: email(org, role),
    password: readFileSync(".env.demo.local", "utf8").trim(),
  })
  if (error) throw Error("Demo authentication failed: " + error.message)
  return client
}
export const record = (
  account_ref,
  borrower_ref,
  dpd = "30",
  source_version = "1",
) => ({
  account_ref,
  borrower_ref,
  dpd,
  source_version,
  opening_due_minor: "125000",
  currency: "INR",
})
export function envelope(org, key, rows) {
  return {
    p_org: id(org),
    p_branch: id(org + "/branch1"),
    p_portfolio: id(org + "/portfolio1"),
    p_key: id(key),
    p_rows: rows,
    p_file_digest: createHash("sha256")
      .update(JSON.stringify(rows))
      .digest("hex"),
  }
}
