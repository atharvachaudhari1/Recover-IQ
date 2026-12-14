import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { after, before, test } from "node:test"
import { deliveryHandler } from "../supabase/functions/_shared/delivery.mjs"
import { razorpayHandler } from "../supabase/functions/_shared/razorpay.mjs"
import { db, envelope, id, login, record, runtime } from "./local-demo.mjs"

const config = runtime()
const org = id("cedar")
const env = {
  SUPABASE_URL: config.url,
  SUPABASE_SERVICE_ROLE_KEY: config.admin,
  RIQ_MODE: "external_sandbox",
  RIQ_SANDBOX_ORG_ID: org,
  RIQ_APP_ORIGIN: "https://demo.example.test",
  RAZORPAY_TEST_KEY_ID: "rzp_test_fixture",
  RAZORPAY_TEST_KEY_SECRET: "dummy-local-only",
  RAZORPAY_TEST_ACCOUNT_ID: "acc_fixture",
  RAZORPAY_TEST_WEBHOOK_SECRET: "dummy-local-verifier",
  RIQ_WORKER_SECRET: "dummy-test-worker-shared-token-32",
  RIQ_SMS_ADAPTER: "local",
  RIQ_EMAIL_ADAPTER: "local",
  RIQ_WHATSAPP_ADAPTER: "cloud_test",
  WHATSAPP_TEST_PHONE_NUMBER_ID: "12345678",
  WHATSAPP_TEST_RECIPIENT: "15555550123",
  WHATSAPP_TEST_TEMPLATE: "synthetic_payment",
  WHATSAPP_POLICY_TEMPLATE: "demo-v1",
  WHATSAPP_APP_SECRET: "dummy-local-whatsapp",
  WHATSAPP_VERIFY_TOKEN: "dummy-handshake",
  WHATSAPP_TEST_TOKEN: "dummy-local-token",
  WHATSAPP_GRAPH_VERSION: "v23.0",
}
const values = (key) => env[key]
const secure = (secret, data) =>
  createHmac("sha256", secret).update(data).digest("hex")
const order = new Map(),
  payment = new Map(),
  refunds = new Map()
const scopedJobs = new Set()
let providerCalls = 0
let graphCalls = 0
let graphStatus = 429
let l1, borrower, other, agent, caseId, visitCase
const provider = async (input, options) => {
  const url = new URL(input)
  if (url.origin === config.url) {
    if (url.pathname.endsWith("/rpc/pending_contact_jobs"))
      return Response.json([...scopedJobs])
    return fetch(input, options)
  }
  if (url.origin === "https://graph.facebook.com") {
    graphCalls++
    const body = JSON.parse(options.body)
    assert.equal(body.to, env.WHATSAPP_TEST_RECIPIENT)
    assert.match(
      body.template.components[0].parameters[0].text,
      /^[a-f0-9-]{36}\/pay$/,
    )
    return Response.json(
      { messages: [{ id: "wamid." + randomUUID() }] },
      { status: graphStatus },
    )
  }
  assert.equal(url.origin, "https://api.razorpay.com")
  assert.equal(
    options.headers.Authorization,
    "Basic " +
      btoa(env.RAZORPAY_TEST_KEY_ID + ":" + env.RAZORPAY_TEST_KEY_SECRET),
  )
  providerCalls++
  const parts = url.pathname.split("/")
  const [, , resource, item] = parts
  if (options.method === "POST") {
    const body = JSON.parse(options.body)
    const suffix = randomUUID().replaceAll("-", "")
    if (resource === "orders") {
      const value = { ...body, id: "order_" + suffix }
      order.set(value.id, value)
      return Response.json(value)
    }
    assert.equal(resource, "payment_links")
    assert.deepEqual(body.notify, { sms: false, email: false })
    assert.equal(body.reminder_enable, false)
    return Response.json({
      ...body,
      id: "plink_" + suffix,
      short_url: "https://rzp.io/i/" + suffix,
    })
  }
  return Response.json(
    (resource === "payments"
      ? payment
      : resource === "refunds"
        ? refunds
        : order
    ).get(item) ?? {},
  )
}
const gateway = razorpayHandler(values, provider)
const worker = deliveryHandler(values, provider)
const result = async (request) => {
  const { data, error } = await request
  assert.ifError(error)
  return data
}
const rpc = (who, name, args) => result(who.rpc(name, args))
async function freshCase(person, dpd = "87") {
  const token = randomUUID().replaceAll("-", "")
  const batch = await rpc(
    l1,
    "import_cases",
    envelope("cedar", token, [record(token, person ?? token, dpd)]),
  )
  return (
    await result(
      l1.from("intake_rows").select("case_id").eq("batch_id", batch).single(),
    )
  ).case_id
}
const byCase = () =>
  result(
    borrower
      .from("case_directory")
      .select("status,due_minor,confirmed_net_minor")
      .eq("id", caseId)
      .single(),
  )
async function checkout(
  user,
  amount,
  kind,
  operation = randomUUID(),
  handler = gateway,
  origin = env.RIQ_APP_ORIGIN,
) {
  const authorization = user
    ? "Bearer " + (await user.auth.getSession()).data.session.access_token
    : ""
  const response = await handler(
    new Request("https://functions.example.test/razorpay-test/checkout", {
      method: "POST",
      headers: { authorization, origin },
      body: JSON.stringify({
        case_id: caseId,
        amount_minor: amount,
        kind,
        operation_id: operation,
      }),
    }),
  )
  return { status: response.status, ...(await response.json()) }
}
function capture(id, amount, kind) {
  const suffix = randomUUID().replaceAll("-", "")
  const captured = {
    id: "pay_" + suffix,
    order_id: kind === "order" ? id : "order_" + suffix,
    currency: "INR",
    amount,
    status: "captured",
    captured: true,
  }
  payment.set(captured.id, captured)
  const payload = { payment: { entity: captured } }
  if (kind === "link") {
    payload.order = { entity: { id: captured.order_id } }
    payload.payment_link = {
      entity: {
        id,
        amount,
        currency: "INR",
        amount_paid: amount,
        status: "paid",
      },
    }
  }
  return {
    event: kind === "order" ? "payment.captured" : "payment_link.paid",
    payload,
  }
}
async function webhook(body, eventId = randomUUID(), forged) {
  const raw = JSON.stringify({
    created_at: Math.floor(Date.now() / 1000),
    account_id: env.RAZORPAY_TEST_ACCOUNT_ID,
    ...body,
  })
  const response = await gateway(
    new Request("https://functions.example.test/razorpay-test/webhook", {
      method: "POST",
      body: raw,
      headers: {
        "x-razorpay-event-id": eventId,
        "x-razorpay-signature":
          forged ?? secure(env.RAZORPAY_TEST_WEBHOOK_SECRET, raw),
      },
    }),
  )
  return { status: response.status, ...(await response.json()) }
}
async function workerCall(
  path = "run",
  body = null,
  token = env.RIQ_WORKER_SECRET,
  handler = worker,
) {
  const response = await handler(
    new Request("https://functions.example.test/delivery-worker/" + path, {
      method: "POST",
      body,
      headers: { authorization: "Bearer " + token },
    }),
  )
  return { status: response.status, ...(await response.json()) }
}
before(async () => {
  ;[l1, borrower, other, agent] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "borrower"),
    login(config, "lotus", "l1"),
    login(config, "cedar", "agent"),
  ])
  caseId = await freshCase("P001")
})
after(() => {
  if (visitCase)
    db(`update public.assignments set ended_at=clock_timestamp()
      where case_id='${visitCase}' and ended_at is null;`)
})

test("Razorpay requires sandbox mode, approved origin, authenticated case scope and service-only RPCs", async () => {
  const before = providerCalls
  assert.equal((await checkout(null, 50000, "order")).status, 401)
  assert.equal((await checkout(other, 50000, "order")).status, 403)
  assert.equal((await checkout(agent, 50000, "order")).status, 403)
  assert.equal(
    (
      await checkout(
        borrower,
        50000,
        "order",
        randomUUID(),
        gateway,
        "https://elsewhere.example.test",
      )
    ).status,
    403,
  )
  const inactive = razorpayHandler(
    (key) =>
      key === "RAZORPAY_TEST_KEY_ID" ? "rzp_live_fixture" : values(key),
    provider,
  )
  assert.equal(
    (await checkout(borrower, 50000, "order", randomUUID(), inactive)).status,
    503,
  )
  assert.ok(
    (
      await borrower.rpc("reserve_test_checkout", {
        p_case: caseId,
        p_operation: randomUUID(),
        p_amount: 50000,
        p_kind: "order",
        p_org: org,
        p_subject: id("cedar/user/borrower"),
      })
    ).error,
  )
  assert.equal(providerCalls, before)
})
test("Razorpay orders bind once; spoof, conflict, replay, concurrent posting and partial receipt fail safely", async () => {
  const before = providerCalls
  const operation = randomUUID()
  const created = await checkout(borrower, 50000, "order", operation)
  assert.equal(created.outcome, "ready", JSON.stringify(created))
  const duplicate = await checkout(borrower, 50000, "order", operation)
  assert.equal(duplicate.provider_id, created.provider_id)
  assert.equal(
    (await checkout(borrower, 50001, "order", operation)).outcome,
    "operation_conflict",
  )
  assert.equal(providerCalls, before + 1)
  assert.equal((await byCase()).due_minor, 125000)
  const body = capture(created.provider_id, 50000, "order")
  assert.equal((await webhook(body, randomUUID(), "0".repeat(64))).status, 401)
  assert.equal(
    (await webhook({ ...body, account_id: "acc_other" })).status,
    400,
  )
  const eventKey = randomUUID()
  const responses = await Promise.all([
    webhook(body, eventKey),
    webhook(body, eventKey),
  ])
  assert.deepEqual(responses.map((x) => x.outcome).sort(), [
    "capture_posted",
    "replay",
  ])
  assert.equal((await webhook(body)).outcome, "duplicate_financial")
  assert.equal((await byCase()).due_minor, 75000)
  assert.deepEqual(
    await result(
      borrower
        .from("receipts")
        .select("amount_minor,mode")
        .eq("case_id", caseId),
    ),
    [{ amount_minor: 50000, mode: "razorpay_test" }],
  )
})
test("Razorpay hosted link settles the remainder, and verified refund reopens the case", async () => {
  const link = await checkout(borrower, 75000, "link")
  assert.match(link.checkout_url, /^https:\/\/rzp\.io\//)
  const mismatch = capture(link.provider_id, 74999, "link")
  assert.equal(
    (await webhook(mismatch)).outcome,
    "intent_amount_or_expiry_mismatch",
  )
  assert.equal((await byCase()).due_minor, 75000)
  const body = capture(link.provider_id, 75000, "link")
  const refund = {
    id: "rfnd_" + randomUUID().replaceAll("-", ""),
    amount: 20000,
    payment_id: body.payload.payment.entity.id,
    status: "processed",
    currency: "INR",
  }
  refunds.set(refund.id, refund)
  const refundBody = {
    event: "refund.processed",
    payload: { refund: { entity: refund } },
  }
  const refundEvent = randomUUID()
  assert.equal(
    (await webhook(refundBody, refundEvent)).outcome,
    "await_capture",
  )
  assert.equal((await webhook(body)).outcome, "capture_posted")
  assert.equal((await byCase()).status, "paid")
  assert.equal(
    (await webhook(refundBody, refundEvent)).outcome,
    "refund_posted",
  )
  assert.deepEqual(await byCase(), {
    status: "open",
    due_minor: 20000,
    confirmed_net_minor: 105000,
  })
  assert.ok(
    await result(
      l1
        .from("work_items")
        .select("id")
        .eq("case_id", caseId)
        .eq("reason", "payment_reconciliation")
        .single(),
    ),
  )
})

async function contactCase(channel) {
  const target = await freshCase()
  db(`insert into public.contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
    select a.org_id,a.borrower_id,'${channel}','repayment_reminder',true,now()+interval '1 hour'
    from public.loan_accounts a join public.cases c on c.account_id=a.id where c.id='${target}';`)
  const create = await rpc(l1, "request_recovery_action", {
    p_case: target,
    p_operation: randomUUID(),
    p_channel: channel,
    p_purpose: "repayment_reminder",
    p_template: "demo-v1",
    p_version: 1,
  })
  assert.equal(create.decision, "ALLOW", JSON.stringify(create))
  const job = db(
    `select j.id from outbox_jobs j join recovery_actions r on r.id=j.action_id where r.case_id='${target}'`,
  )
  scopedJobs.add(job)
  return { target, job }
}
const jobState = (job) => db(`select state from outbox_jobs where id='${job}'`)
test("cloud worker checks authorization and policy, labels SMS/email simulation, and handles throttled WhatsApp", async () => {
  assert.equal((await workerCall("run", null, "incorrect")).status, 401)
  const sms = await contactCase("sms")
  const email = await contactCase("email")
  const whatsapp = await contactCase("whatsapp")
  const before = graphCalls
  const first = await workerCall()
  assert.equal(first.status, 200, JSON.stringify(first))
  assert.equal(jobState(sms.job), "simulated")
  assert.equal(jobState(email.job), "simulated")
  assert.equal(jobState(whatsapp.job), "pending")
  assert.equal(graphCalls - before, 1)
  assert.equal((await workerCall()).status, 200)
  assert.equal(graphCalls - before, 1)
  db(
    `update outbox_jobs set next_attempt_at=now()-interval '1 second' where id='${whatsapp.job}'`,
  )
  graphStatus = 200
  const outcomes = await Promise.all([workerCall(), workerCall()])
  assert.ok(
    outcomes.every((item) => item.status === 200),
    JSON.stringify(outcomes),
  )
  assert.equal(graphCalls - before, 2)
  assert.equal(jobState(whatsapp.job), "accepted")
  const ref = db(
    `select provider_reference from outbox_jobs where id='${whatsapp.job}'`,
  )
  assert.ok(
    (
      await l1
        .from("outbox_jobs")
        .select("provider_reference")
        .eq("id", whatsapp.job)
    ).error,
  )

  const report = (status) =>
    JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: {
                  phone_number_id: env.WHATSAPP_TEST_PHONE_NUMBER_ID,
                },
                statuses: [
                  {
                    id: ref,
                    recipient_id: env.WHATSAPP_TEST_RECIPIENT,
                    status,
                  },
                ],
              },
            },
          ],
        },
      ],
    })
  const notify = async (body, forged) =>
    worker(
      new Request("https://functions.example.test/delivery-worker/whatsapp", {
        method: "POST",
        body,
        headers: {
          "x-hub-signature-256":
            "sha256=" + (forged ?? secure(env.WHATSAPP_APP_SECRET, body)),
        },
      }),
    )
  assert.equal((await notify(report("read"), "0".repeat(64))).status, 401)
  assert.equal((await notify(report("delivered"))).status, 200)
  assert.equal((await notify(report("sent"))).status, 200)
  assert.equal(
    db(`select delivery_status from outbox_jobs where id='${whatsapp.job}'`),
    "delivered",
  )
  const checkpoint = await workerCall("checkpoint")
  assert.equal(checkpoint.verified, true)
  assert.match(checkpoint.sequence, /^\d+$/)
  assert.equal(
    (await workerCall("rescore", JSON.stringify({ case_id: whatsapp.target })))
      .rescored,
    true,
  )
})

test("visit evidence review is scoped and independent; opt-in retention redacts detail and preserves the chain", async () => {
  const target = await freshCase("P001")
  visitCase = target
  db(`insert into assignments(org_id,case_id,agent_id,effort,reason)
    values('${org}','${target}','${id("cedar/member/agent")}',1,'seed');`)
  const lease = await rpc(agent, "issue_field_lease", { p_case: target })
  const activity = await rpc(agent, "submit_field_activity", {
    p_case: target,
    p_operation: randomUUID(),
    p_lease: lease.id,
    p_kind: "visit",
    p_words: "कृत्रिम पुनर्भुगतान नोंद",
    p_language: "mr",
    p_observed_at: new Date().toISOString(),
    p_latitude: 19.271,
    p_longitude: 72.934,
    p_accuracy: 44,
  })
  assert.equal(activity.outcome, "accepted", JSON.stringify(activity))
  const review = { p_activity: activity.activity_id, p_outcome: "confirmed" }
  assert.equal(
    await rpc(agent, "review_field_visit", review),
    "permission_denied",
  )
  assert.equal(
    await rpc(other, "review_field_visit", review),
    "permission_denied",
  )
  assert.equal(await rpc(l1, "review_field_visit", review), "recorded")
  assert.equal(await rpc(l1, "review_field_visit", review), "recorded")
  assert.equal(
    await rpc(l1, "review_field_visit", {
      ...review,
      p_outcome: "insufficient",
    }),
    "already_reviewed",
  )
  const reviews = (user) =>
    result(
      user
        .from("field_visit_reviews")
        .select("outcome")
        .eq("activity_id", activity.activity_id),
    )
  assert.deepEqual(await reviews(borrower), [])
  assert.deepEqual(await reviews(l1), [{ outcome: "confirmed" }])
  db(
    `update public.activities set accepted_at=now()-interval '31 days' where id='${activity.activity_id}';`,
  )
  assert.equal(
    JSON.parse(db(`select public.run_demo_maintenance('${org}');`))
      .retention_enabled,
    false,
  )
  db(`insert into riq_private.synthetic_enrollment(org_id) values('${org}');`)
  try {
    assert.ok(
      JSON.parse(db(`select public.run_demo_maintenance('${org}');`))
        .redacted_activities >= 1,
    )
    const row = await result(
      l1
        .from("activities")
        .select("latitude_cell,original_words,redacted_at")
        .eq("id", activity.activity_id)
        .single(),
    )
    assert.equal(row.latitude_cell, null)
    assert.match(row.original_words, /expired synthetic/)
    assert.ok(row.redacted_at)
    assert.equal((await workerCall("checkpoint")).verified, true)
  } finally {
    db(`delete from riq_private.synthetic_enrollment where org_id='${org}';`)
  }
})

test("hosted simulation verifies a tenant-enrolled intent and replays the same signed event", async () => {
  const target = await freshCase("P001")
  const checkout = await rpc(borrower, "create_payment_intent", {
    p_case: target,
    p_operation: randomUUID(),
    p_amount: 125000,
  })
  const handler = deliveryHandler((key) => {
    if (key === "RIQ_MODE") return "hosted_synthetic"
    if (key === "RIQ_WHATSAPP_ADAPTER") return "local"
    return env[key]
  }, provider)
  const call = () =>
    workerCall(
      "simulate-payment",
      JSON.stringify({ intent_id: checkout.intent_id }),
      env.RIQ_WORKER_SECRET,
      handler,
    )
  assert.equal((await call()).outcome, "synthetic_scope_required")
  db(`insert into riq_private.synthetic_enrollment(org_id) values('${org}');`)
  try {
    const capture = await call()
    assert.equal(capture.outcome, "capture_posted", JSON.stringify(capture))
    assert.equal((await call()).outcome, "replay")
    const view = await result(
      borrower
        .from("case_directory")
        .select("status,due_minor")
        .eq("id", target)
        .single(),
    )
    assert.deepEqual(view, { status: "paid", due_minor: 0 })
  } finally {
    db(`delete from riq_private.synthetic_enrollment where org_id='${org}';`)
  }
})
