import { before, test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID, createHmac } from "node:crypto"
import { spawn } from "node:child_process"
import {
  databaseContainer,
  db,
  envelope,
  id,
  login,
  record,
  runtime,
} from "./local-demo.mjs"
import { sandboxBody, signedSandboxEvent } from "./payment-sandbox.mjs"

const config = runtime()
const org = id("cedar"),
  branch = id("cedar/branch1"),
  portfolio = id("cedar/portfolio1")
let l1,
  l2,
  borrower,
  other,
  agent,
  exec,
  caseId,
  initial,
  promise,
  partialIntent,
  capture,
  settlement
async function result(request) {
  const { data, error } = await request
  assert.ifError(error)
  return data
}
const rpc = (who, fn, args) => result(who.rpc(fn, args))
const pay = (actor, amount, operation = randomUUID()) =>
  rpc(actor, "create_payment_intent", {
    p_case: caseId,
    p_operation: operation,
    p_amount: amount,
  })
const summary = (actor = l1) =>
  rpc(actor, "operations_summary", {
    p_org: org,
    p_branch: branch,
    p_portfolio: portfolio,
  })
const byCase = (actor = l1) =>
  result(
    actor
      .from("case_directory")
      .select("id,status,confirmed_net_minor,due_minor,paid_at")
      .eq("id", caseId)
      .single(),
  )
const delivery = (body) => signedSandboxEvent(JSON.stringify(body))
function deliverConcurrently(body) {
  const raw = JSON.stringify(body)
  const encoded = Buffer.from(raw, "utf8").toString("hex")
  const key = db("select encode(secret,'hex') from riq_private.sandbox_signing")
  const sig = createHmac("sha256", Buffer.from(key, "hex"))
    .update(raw)
    .digest("hex")
  return new Promise((resolve, reject) => {
    const process = spawn("docker", [
      "exec",
      "-i",
      databaseContainer,
      "psql",
      "-X",
      "-qAt",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ])
    let output = "",
      error = ""
    process.stdout.on("data", (chunk) => (output += chunk))
    process.stderr.on("data", (chunk) => (error += chunk))
    process.on("error", reject)
    process.on("close", (code) =>
      code === 0 ? resolve(JSON.parse(output)) : reject(new Error(error)),
    )
    process.stdin.end(
      `select riq_private.ingest_sandbox_payment(convert_from(decode('${encoded}','hex'),'UTF8'),'${sig}');`,
    )
  })
}
before(async () => {
  ;[l1, l2, borrower, other, agent, exec] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "l2"),
    login(config, "cedar", "borrower"),
    login(config, "lotus", "l1"),
    login(config, "cedar", "agent"),
    login(config, "cedar", "executive"),
  ])
  const source = randomUUID().replaceAll("-", "")
  const batch = await rpc(
    l1,
    "import_cases",
    envelope("cedar", source, [record(source, "P001", "88")]),
  )
  caseId = (
    await result(
      l1.from("intake_rows").select("case_id").eq("batch_id", batch).single(),
    )
  ).case_id
  assert.match(caseId, /^[a-f0-9-]{36}$/)
  initial = await summary()
  const input = await rpc(borrower, "submit_borrower_request", {
    p_case: caseId,
    p_operation: randomUUID(),
    p_kind: "promise",
    p_body: {
      amount_minor: "100000",
      due_on: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    },
  })
  assert.equal(input.outcome, "accepted")
  promise = input.record_id
})
test("borrower checkout creates a pending test intent, with role restrictions and retry identity", async () => {
  const key = randomUUID()
  assert.equal((await pay(other, 50000)).outcome, "permission_denied")
  assert.equal((await pay(agent, 50000)).outcome, "permission_denied")
  assert.equal(
    (await pay(borrower, 125001)).outcome,
    "invalid_amount_or_case_state",
  )
  const created = await pay(borrower, 50000, key)
  assert.equal(created.mode, "local_simulation")
  partialIntent = created.intent_id
  assert.equal((await pay(borrower, 50000, key)).intent_id, partialIntent)
  assert.equal((await pay(borrower, 60000, key)).outcome, "operation_conflict")
  assert.equal((await byCase()).confirmed_net_minor, 0)
})
test("spoofed signatures and anonymous or browser settlement requests cannot post", async () => {
  const body = sandboxBody(partialIntent)
  assert.equal(
    signedSandboxEvent(JSON.stringify(body), "0".repeat(64)).outcome,
    "invalid_signature",
  )
  assert.ok(
    (await borrower.from("cases").update({ status: "paid" }).eq("id", caseId))
      .error,
  )
  assert.ok(
    (
      await borrower.rpc("ingest_sandbox_payment", {
        raw: JSON.stringify(body),
        signature: "0".repeat(64),
      })
    ).error,
  )
  assert.equal((await byCase()).status, "open")
})
test("a mismatched signed event creates a reconciliation item with no credit", async () => {
  const body = sandboxBody(partialIntent, { amount_minor: "1" })
  assert.equal(delivery(body).outcome, "intent_amount_or_expiry_mismatch")
  assert.equal((await byCase()).confirmed_net_minor, 0)
  const review = await result(
    l2
      .from("work_items")
      .select("reason")
      .eq("case_id", caseId)
      .eq("reason", "payment_reconciliation"),
  )
  assert.deepEqual(review, [{ reason: "payment_reconciliation" }])
})
test("concurrent signed callbacks post one partial credit and one digital receipt", async () => {
  capture = sandboxBody(partialIntent)
  const outputs = await Promise.all([
    deliverConcurrently(capture),
    deliverConcurrently(capture),
  ])
  assert.deepEqual(outputs.map((result) => result.outcome).sort(), [
    "capture_posted",
    "replay",
  ])
  assert.deepEqual(await byCase(), {
    id: caseId,
    status: "open",
    confirmed_net_minor: 50000,
    due_minor: 75000,
    paid_at: null,
  })
  const receipts = await result(
    borrower.from("receipts").select("amount_minor,mode").eq("case_id", caseId),
  )
  assert.deepEqual(receipts, [
    { amount_minor: 50000, mode: "local_simulation" },
  ])
  const state = await result(
    l2.from("promises").select("state").eq("id", promise).single(),
  )
  assert.equal(state.state, "partial")
  const latest = await result(
    l1
      .from("risk_scores")
      .select("factors")
      .eq("case_id", caseId)
      .order("scored_at", { ascending: false })
      .limit(1)
      .single(),
  )
  assert.equal(latest.factors.eligible_overdue_minor.value, 75000)
  assert.equal(latest.factors.repayment_gap.value, 0.6)
})
test("financial identity deduplicates different events and conflicts leave the balance unchanged", async () => {
  assert.equal(
    delivery({ ...capture, event_id: randomUUID() }).outcome,
    "duplicate_financial",
  )
  assert.equal(
    delivery({ ...capture, amount_minor: "1" }).outcome,
    "event_conflict",
  )
  assert.equal((await byCase()).confirmed_net_minor, 50000)
})
test("a signed failure never marks a case paid", async () => {
  const entry = await pay(l2, 20000)
  const status = delivery(sandboxBody(entry.intent_id, { kind: "failed" }))
  assert.equal(status.outcome, "recorded_failure")
  assert.equal((await byCase()).confirmed_net_minor, 50000)
  assert.equal(
    (
      await result(
        l2
          .from("payment_intents")
          .select("state")
          .eq("id", entry.intent_id)
          .single(),
      )
    ).state,
    "failed",
  )
})
test("verified complete settlement converges across independently authenticated roles", async () => {
  const entry = await pay(borrower, 75000)
  settlement = sandboxBody(entry.intent_id)
  assert.equal(delivery(settlement).outcome, "capture_posted")
  const [view1, view2, view3] = await Promise.all([
    byCase(l1),
    byCase(l2),
    byCase(borrower),
  ])
  assert.deepEqual(view1, view2)
  assert.deepEqual(view2, view3)
  assert.equal(view1.status, "paid")
  assert.ok(view1.paid_at)
  assert.equal(view1.due_minor, 0)
  assert.equal(
    (
      await result(
        borrower.from("promises").select("state").eq("id", promise).single(),
      )
    ).state,
    "fulfilled",
  )
  assert.equal((await pay(borrower, 1)).outcome, "invalid_amount_or_case_state")
})
test("signed refund is bounded, issues an adjustment and reopens the case", async () => {
  const invalid = sandboxBody(settlement.intent_id, {
    kind: "refund",
    reverses_financial_id: settlement.financial_id,
    amount_minor: "75001",
  })
  assert.equal(delivery(invalid).outcome, "refund_mismatch")
  const correct = sandboxBody(settlement.intent_id, {
    kind: "refund",
    reverses_financial_id: settlement.financial_id,
    amount_minor: "30000",
  })
  assert.equal(delivery(correct).outcome, "refund_posted")
  assert.equal(delivery(correct).outcome, "replay")
  const caseRow = await byCase(borrower)
  assert.deepEqual(caseRow, {
    id: caseId,
    status: "open",
    confirmed_net_minor: 95000,
    due_minor: 30000,
    paid_at: null,
  })
  assert.equal(
    (
      await result(
        l2.from("promises").select("state").eq("id", promise).single(),
      )
    ).state,
    "partial",
  )
  assert.deepEqual(
    (
      await result(
        borrower.from("receipts").select("amount_minor").eq("case_id", caseId),
      )
    )
      .map((r) => r.amount_minor)
      .sort((a, b) => a - b),
    [-30000, 50000, 75000],
  )
})
test("scoped metrics use posted totals and recorded costs with a reproducible denominator", async () => {
  const params = {
    p_case: caseId,
    p_operation: randomUUID(),
    p_category: "staff_time",
    p_amount: 1255,
  }
  assert.equal(
    (await rpc(borrower, "record_sandbox_cost", params)).outcome,
    "permission_denied",
  )
  assert.equal(
    (await rpc(l2, "record_sandbox_cost", params)).outcome,
    "recorded",
  )
  assert.equal((await rpc(l2, "record_sandbox_cost", params)).replay, true)
  const [manager, executive] = await Promise.all([summary(l2), summary(exec)])
  assert.equal(
    Number(manager.collected_minor) - Number(initial.collected_minor),
    95000,
  )
  assert.equal(Number(manager.cost_minor) - Number(initial.cost_minor), 1255)
  assert.equal(manager.collected_minor, executive.collected_minor)
  assert.equal(
    manager.collection_pct,
    Math.round(
      (10000 * Number(manager.collected_minor)) / Number(manager.opening_minor),
    ) / 100,
  )
})
test("raw postings and unrelated tenants stay outside receipts or reporting", async () => {
  assert.deepEqual(
    await result(other.from("receipts").select("id").eq("case_id", caseId)),
    [],
  )
  assert.ok(
    (await borrower.from("payment_postings").select("*").eq("case_id", caseId))
      .error,
  )
  assert.equal(
    (await other.rpc("operations_summary", { p_org: org })).error?.code,
    "42501",
  )
  const own = await rpc(agent, "field_performance", { p_org: org })
  assert.equal(own.length, 1)
  assert.equal(own[0].agent_id, id("cedar/member/agent"))
  assert.equal(own[0].rank, null)
})
test(
  "live case invalidation delivers to an authorized session and excludes another organization",
  { timeout: 15000 },
  async () => {
    let received
    let foreign = 0
    for (const client of [l2, other]) {
      const {
        data: { session },
        error,
      } = await client.auth.getSession()
      assert.ifError(error)
      await client.realtime.setAuth(session.access_token)
    }
    const selector = {
      event: "UPDATE",
      schema: "public",
      table: "case_updates",
      filter: "case_id=eq." + caseId,
    }
    const options = {
      config: { postgres_changes_options: { wait: true, timeout: 5000 } },
    }
    const own = l2
      .channel(randomUUID(), options)
      .on("postgres_changes", selector, (body) => {
        received = body
      })
    const hidden = other
      .channel(randomUUID(), options)
      .on("postgres_changes", selector, () => {
        foreign++
      })
    const subscribe = (channel) =>
      new Promise((resolve, reject) =>
        channel.subscribe((status, error) => {
          if (status === "SUBSCRIBED") resolve()
          else reject(error ?? new Error(status))
        }),
      )
    try {
      await Promise.all([subscribe(own), subscribe(hidden)])
      db(`update cases set updated_at=clock_timestamp() where id='${caseId}'`)
      for (let i = 0; i < 40 && !received; i++)
        await new Promise((resolve) => setTimeout(resolve, 200))
      assert.ok(received)
      assert.deepEqual(Object.keys(received.new).sort(), [
        "case_id",
        "org_id",
        "revision",
      ])
      assert.equal(received.new.case_id, caseId)
      assert.equal(foreign, 0)
    } finally {
      await Promise.all([l2.removeChannel(own), other.removeChannel(hidden)])
      l2.realtime.disconnect()
      other.realtime.disconnect()
    }
  },
)
