import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { hostedDemo } from "./hosted-demo.mjs"
import { hostedPostgres } from "./hosted-postgres.mjs"
import { envelope, id, record } from "./local-demo.mjs"
import { checkPublicRealtime, vercelOrigin } from "./public-site-check.mjs"

const project = process.argv[2]
const deployment = process.argv[3] ? vercelOrigin(process.argv[3]) : undefined
const demo = hostedDemo(project)
const db = hostedPostgres(project)
const org = id("cedar")
const sessions = []
const result = async (request) => {
  const { data, error, status } = await request
  if (error) {
    const tag = /fetch failed/i.test(error.message ?? "")
      ? "network fetch failed"
      : error.code || "HTTP " + status
    throw Error("Hosted Supabase request failed (" + tag + ").")
  }
  return data
}
const rpc = (client, name, args) => result(client.rpc(name, args))
const validId = (value) => {
  assert.match(value, /^[a-f0-9-]{36}$/)
  return value
}
async function login(orgName, role) {
  const client = await demo.login(orgName, role)
  sessions.push(client)
  return client
}
async function eventually(label, check, time = 85000) {
  const end = Date.now() + time
  do {
    if (await check()) return
    await delay(500)
  } while (Date.now() < end)
  throw Error("Timed out waiting for " + label + ".")
}
async function verifyRealtime(authorized, unrelated, target, change) {
  const listener = {
    event: "UPDATE",
    schema: "public",
    table: "case_updates",
    filter: "case_id=eq." + target,
  }
  let delivered
  let leaked = false
  const channels = []
  try {
    for (const [client, receive] of [
      [
        authorized,
        (event) => {
          delivered = event.new
        },
      ],
      [
        unrelated,
        () => {
          leaked = true
        },
      ],
    ]) {
      const { session } = await result(client.auth.getSession())
      await client.realtime.setAuth(session.access_token)
      const channel = client
        .channel(randomUUID())
        .on("postgres_changes", listener, receive)
      channels.push([client, channel])
      await new Promise((resolve, reject) => {
        channel.subscribe((status) => {
          if (status === "SUBSCRIBED") resolve()
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
            reject(
              Error("Hosted Realtime subscription failed (" + status + ")."),
            )
        }, 12000)
      })
    }
    await change()
    await eventually("the authorized Realtime change", () => delivered, 18000)
    assert.equal(delivered.case_id, target)
    assert.deepEqual(Object.keys(delivered).sort(), [
      "case_id",
      "org_id",
      "revision",
    ])
    await delay(1200)
    assert.equal(leaked, false)
    console.log(
      "Hosted Realtime delivered the scoped revision and withheld it from Lotus.",
    )
  } finally {
    await Promise.all(
      channels.map(async ([client, channel]) => {
        await client.removeChannel(channel)
        client.realtime.disconnect()
      }),
    )
  }
}

async function verifyLearning() {
  const owner = await login("lotus", "l1")
  const peer = await login("lotus", "l1peer")
  const scope = {
    p_org: id("lotus"),
    p_branch: id("lotus/branch1"),
    p_portfolio: id("lotus/portfolio1"),
  }
  const policy = await result(
    owner
      .from("policy_versions")
      .select("id,config")
      .eq("branch_id", scope.p_branch)
      .eq("portfolio_id", scope.p_portfolio)
      .eq("state", "active")
      .single(),
  )
  const candidate = {
    ...policy.config,
    medium: 41,
    weights: { ...policy.config.weights, dpd: 70 },
  }
  const stats = await rpc(owner, "evaluate_learning", {
    ...scope,
    p_config: candidate,
  })
  assert.equal(stats.base_policy_id, policy.id)
  assert.ok(stats.sample_size > 0)
  const expiry = new Date(Date.now() + 30 * 86400000).toISOString()
  const proposal = await rpc(owner, "propose_learning", {
    ...scope,
    p_config: candidate,
    p_expires: expiry,
  })
  assert.equal(
    (await rpc(owner, "approve_policy", { p_id: proposal })).outcome,
    "self_approval",
  )
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: proposal })).outcome,
    "activated",
  )
  const rollback = await rpc(owner, "propose_rollback", {
    p_version: policy.id,
    p_expires: expiry,
  })
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: rollback })).outcome,
    "activated",
  )
  const restored = await result(
    owner.from("policy_versions").select("config").eq("id", rollback).single(),
  )
  assert.deepEqual(restored.config, policy.config)
  console.log(
    "Hosted manager learning required independent approval and restored the prior policy via rollback.",
  )
}

let assignmentCase
try {
  const manager = await login("cedar", "l1")
  const reviewer = await login("cedar", "l2")
  const borrower = await login("cedar", "borrower")
  const originalAgent = await login("cedar", "agent")
  const replacement = await login("cedar", "agent2")
  const foreign = await login("lotus", "l1")
  const unique = randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()
  const account = "W" + unique + "A"
  const contactAccount = "W" + unique + "B"
  const contactBorrower = "P" + unique
  const inputs = [
    record(account, "P001", "110"),
    record(contactAccount, contactBorrower, "8"),
  ]
  const initial = envelope("cedar", unique + "/intake", inputs)
  const imported = await rpc(manager, "import_cases", initial)
  assert.equal(await rpc(manager, "import_cases", initial), imported)
  const cases = (batch) =>
    result(
      manager
        .from("intake_rows")
        .select("case_id,disposition")
        .eq("batch_id", batch)
        .order("row_no"),
    )
  const rows = await cases(imported)
  const target = validId(rows[0].case_id)
  const contactCase = validId(rows[1].case_id)
  assert.notEqual(contactCase, target)
  const duplicate = await rpc(
    manager,
    "import_cases",
    envelope("cedar", unique + "/duplicate", inputs),
  )
  assert.deepEqual(
    (await cases(duplicate)).map((row) => row.case_id),
    [target, contactCase],
  )
  console.log(
    "Hosted intake retries and re-imports preserved the two canonical cases.",
  )

  db(`insert into public.case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
  values('${org}','${target}',4,180000,'400001','en',array['field']); select riq_private.score_case('${target}');`)
  const ranked = await result(
    manager
      .from("ranked_cases")
      .select("id,score,defaulted,lane")
      .in("id", [target, contactCase])
      .order("score", { ascending: false }),
  )
  assert.equal(ranked[0].id, target)
  assert.equal(ranked[0].defaulted, true)
  assert.equal(ranked[0].lane, "field")
  assert.ok(ranked[0].score > ranked[1].score)
  const readCase = (client) =>
    result(
      client.from("case_directory").select("id").eq("id", target).maybeSingle(),
    )
  const version = (id) =>
    Number(db(`select version from public.cases where id='${id}';`))
  const eligible = await rpc(manager, "allocation_candidates", {
    p_case: target,
  })
  const oldAgent = id("cedar/member/agent")
  const newAgent = id("cedar/member/agent2")
  assert.ok(eligible.some((row) => row.agent_id === oldAgent))
  assert.ok(eligible.some((row) => row.agent_id === newAgent))
  const assign = (p_override) =>
    rpc(manager, "assign_case", {
      p_case: target,
      p_version: version(target),
      p_override,
      p_reason: "Synthetic hosted acceptance",
    })
  assert.equal((await assign(oldAgent)).outcome, "assigned")
  assignmentCase = target
  assert.equal((await readCase(originalAgent)).id, target)
  assert.equal((await assign(newAgent)).outcome, "reassigned")
  assert.equal(await readCase(originalAgent), null)
  assert.equal((await readCase(replacement)).id, target)
  assert.equal(await readCase(foreign), null)
  console.log(
    "Hosted default classification, priority, eligibility, reassignment and scope passed.",
  )

  const request = async (p_kind, p_body, p_operation = randomUUID()) => {
    const args = { p_case: target, p_kind, p_body, p_operation }
    // The same operation ID makes recovery from an uncertain HTTP response safe.
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await borrower.rpc("submit_borrower_request", args)
      if (
        !response.error ||
        ![0, 502, 503, 504].includes(response.status) ||
        attempt === 2
      )
        return result(response)
      await delay(350 * (attempt + 1))
    }
  }
  const contact = (p_case, p_template = "demo-v1") =>
    rpc(manager, "request_recovery_action", {
      p_case,
      p_version: version(p_case),
      p_operation: randomUUID(),
      p_channel: "sms",
      p_purpose: "repayment_reminder",
      p_template,
    })
  const disputeBody = {
    category: "balance",
    summary: "Synthetic hosted balance review.",
  }
  const dispute = await request("dispute", disputeBody)
  assert.equal(dispute.outcome, "accepted")
  const blocked = await contact(target)
  assert.equal(blocked.reason, "active_hold")
  const disputeReview = await result(
    reviewer
      .from("work_items")
      .select("owner_id,reason")
      .eq("dispute_id", dispute.record_id)
      .single(),
  )
  assert.equal(disputeReview.owner_id, id("cedar/member/l2"))
  assert.equal(
    (
      await rpc(reviewer, "resolve_dispute", {
        p_dispute: dispute.record_id,
        p_resolution: "source_reviewed",
      })
    ).outcome,
    "resolved",
  )
  let promise
  const promiseOperation = randomUUID()
  const promiseBody = {
    amount_minor: "25000",
    due_on: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
  }
  const checkPromiseRealtime = () =>
    verifyRealtime(reviewer, foreign, target, async () => {
      promise = await request("promise", promiseBody, promiseOperation)
      assert.equal(promise.outcome, "accepted")
    })
  if (deployment)
    await checkPublicRealtime(deployment, demo, target, checkPromiseRealtime)
  else await checkPromiseRealtime()
  assert.equal(
    (await request("promise", promiseBody, promiseOperation)).record_id,
    promise.record_id,
  )
  db(
    `update public.promises set due_at=clock_timestamp()-interval '1 second' where id='${validId(promise.record_id)}';`,
  )
  db(`insert into public.contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
    select org_id,id,'sms','repayment_reminder',true,clock_timestamp()+interval '30 minutes'
    from public.borrowers where org_id='${org}' and source_key='${contactBorrower}';`)
  const wrongTemplate = await contact(contactCase, "demo-v2")
  assert.equal(wrongTemplate.decision, "DENY")
  const authorized = await contact(contactCase)
  assert.equal(authorized.decision, "ALLOW")
  assert.equal((await contact(contactCase)).reason, "channel_limit")
  console.log(
    "Hosted promise and dispute routing, holds, template checks and contact caps passed.",
  )

  await verifyLearning()
  await eventually(
    "scheduled contact dispatch and promise escalation",
    async () => {
      const job = await result(
        manager
          .from("outbox_jobs")
          .select("state,transport")
          .eq("action_id", authorized.action_id)
          .single(),
      )
      const due = await result(
        reviewer
          .from("work_items")
          .select("owner_id,reason")
          .eq("promise_id", promise.record_id)
          .maybeSingle(),
      )
      if (job.state !== "simulated" || !due) return false
      assert.equal(job.transport, "local_adapter")
      assert.equal(due.reason, "broken_promise")
      assert.equal(due.owner_id, id("cedar/member/l2"))
      return true
    },
  )
  console.log(
    "Supabase Cron dispatched a labeled local simulation and escalated the overdue promise.",
  )

  const audit = await rpc(manager, "verify_audit", { p_org: org })
  assert.equal(audit.valid, true)
  const tamper = await manager
    .from("audit_events")
    .update({ action: "synthetic_audit_check" })
    .eq("case_id", target)
  assert.equal(tamper.error?.code, "42501")
  console.log(
    "Hosted audit chain verified and authenticated table mutation was denied.",
  )
} finally {
  if (assignmentCase)
    db(
      `update public.assignments set ended_at=clock_timestamp() where case_id='${assignmentCase}' and ended_at is null;`,
    )
  await Promise.allSettled(
    sessions.map((client) => client.auth.signOut({ scope: "local" })),
  )
}
