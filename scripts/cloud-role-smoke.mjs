import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"
import { email, id, options } from "./local-demo.mjs"
import { hostedDemoCredentialsPath } from "./hosted-demo-credentials.mjs"

const demand = (condition, label) => {
  if (!condition) throw Error(label)
}

async function run() {
  const project = process.argv[2]
  demand(
    /^[a-z0-9]{20}$/.test(project ?? ""),
    "Supply the verified Supabase project ref.",
  )
  const config = parseEnv(readFileSync(".env.hosted.local", "utf8"))
  const origin = "https://" + project + ".supabase.co"
  const key = config.VITE_SUPABASE_PUBLISHABLE_KEY
  demand(
    config.VITE_RIQ_MODE === "hosted_synthetic" &&
      config.VITE_SUPABASE_URL === origin &&
      /^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? ""),
    "The hosted frontend profile does not match the target.",
  )
  const { passwords } = JSON.parse(
    readFileSync(hostedDemoCredentialsPath(project), "utf8"),
  )
  const clients = []
  const create = () => createClient(origin, key, options)
  const cedar = id("cedar")
  const lotus = id("lotus")

  async function login(org, role) {
    const name = email(org, role)
    const password = passwords?.[name]
    demand(
      typeof password === "string" && password.length >= 24,
      "A private demo credential is missing.",
    )
    const client = create()
    const { data, error } = await client.auth.signInWithPassword({
      email: name,
      password,
    })
    demand(
      !error && data.session && data.user,
      "Hosted sign-in failed for " + org + " " + role + ".",
    )
    clients.push({ client, role, org })

    const member = await client
      .from("memberships")
      .select("org_id,role")
      .eq("user_id", data.user.id)
      .eq("active", true)
      .single()
    demand(
      !member.error &&
        member.data.org_id === id(org) &&
        member.data.role === role,
      "Hosted membership failed for " + org + " " + role + ".",
    )
    const own = await client
      .from("case_directory")
      .select("id")
      .eq("org_id", id(org))
      .limit(1)
    demand(
      !own.error && own.data.length === 1,
      "Seeded case scope failed for " + org + " " + role + ".",
    )
    console.log(
      "Passed hosted sign-in, membership and case scope for " +
        org +
        " " +
        role +
        ".",
    )
    return client
  }

  let verified = false
  try {
    const sessions = new Map()
    for (const role of ["executive", "l1", "l2", "agent", "borrower"]) {
      sessions.set(role, await login("cedar", role))
    }
    const other = await login("lotus", "l1")
    const opposite = (client, org) =>
      client.from("case_directory").select("id").eq("org_id", org).limit(1)
    const anonymous = create()
    const checks = await Promise.all([
      opposite(sessions.get("l1"), lotus),
      opposite(other, cedar),
      sessions
        .get("borrower")
        .from("borrower_private")
        .select("encrypted_details")
        .limit(0),
      anonymous.rpc("verify_audit", { p_org: cedar }),
      sessions.get("l1").rpc("verify_audit", { p_org: cedar }),
    ])
    demand(
      checks.slice(0, 2).every((item) => !item.error && item.data.length === 0),
      "Hosted tenant isolation check failed.",
    )
    demand(
      checks[2].error?.code === "42501",
      "The hosted borrower private field was not denied.",
    )
    demand(
      Boolean(checks[3].error),
      "The hosted anonymous audit RPC was not denied.",
    )
    demand(
      !checks[4].error && checks[4].data.valid === true,
      "The hosted audit chain check failed.",
    )
    verified = true
    console.log(
      "Passed hosted tenant isolation, private-field denial, anonymous RPC denial and audit verification.",
    )
  } finally {
    // Clean up sessions that authenticated before an assertion or request failed.
    const results = await Promise.allSettled(
      clients.map(async ({ client, role, org }) => {
        const { error } = await client.auth.signOut({ scope: "local" })
        const { data } = await client.auth.getSession()
        demand(
          !error && !data.session,
          "Hosted sign-out failed for " + org + " " + role + ".",
        )
      }),
    )
    if (verified) {
      for (const result of results)
        if (result.status === "rejected") throw result.reason
      console.log("Passed hosted sign-out for all six independent sessions.")
    }
  }
}

run().catch((error) => {
  if (error instanceof SyntaxError || error.code)
    console.error(
      "The private configuration or hosted request could not be loaded.",
    )
  else console.error(error.message)
  process.exitCode = 1
})
