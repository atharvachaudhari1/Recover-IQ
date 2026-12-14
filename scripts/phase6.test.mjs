import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { db, envelope, id, login, record, runtime } from "./local-demo.mjs"

const config = runtime()
const org = id("cedar")
let l1,
  l2,
  agent,
  agent2,
  borrower,
  other,
  caseId,
  lease,
  call,
  dispute,
  latestPromise
async function result(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}
const rpc = (client, fn, params) => result(client.rpc(fn, params))
const request = (
  client,
  kind,
  body,
  operation = randomUUID(),
  target = caseId,
) =>
  rpc(client, "submit_borrower_request", {
    p_case: target,
    p_operation: operation,
    p_kind: kind,
    p_body: body,
  })
const field = (client, params) => rpc(client, "submit_field_activity", params)
const version = () =>
  Number(db(`select version from cases where id='${caseId}'`))
const safeId = (value) => {
  assert.match(value, /^[a-f0-9-]{36}$/)
  return value
}
const future = () =>
  new Date(Date.now() + 86400000 * 4).toISOString().slice(0, 10)
function assignment(candidate) {
  return rpc(l1, "assign_case", {
    p_case: caseId,
    p_version: version(),
    p_override: id("cedar/member/" + candidate),
    p_reason: "Synthetic Phase 6 field authorization",
  })
}
before(async () => {
  ;[l1, l2, agent, agent2, borrower, other] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "l2"),
    login(config, "cedar", "agent"),
    login(config, "cedar", "agent2"),
    login(config, "cedar", "borrower"),
    login(config, "lotus", "l1"),
  ])
  const source = randomUUID().replaceAll("-", "")
  const batch = await rpc(
    l1,
    "import_cases",
    envelope("cedar", source, [record(source, "P001", "99")]),
  )
  const made = await result(
    l1.from("intake_rows").select("case_id").eq("batch_id", batch).single(),
  )
  caseId = safeId(made.case_id)
  db(`insert into case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
    values('${org}','${caseId}',4,200000,'400001','en',array['field']);`)
  assert.equal((await assignment("agent")).outcome, "assigned")
  lease = await rpc(agent, "issue_field_lease", { p_case: caseId })
  call = {
    p_case: caseId,
    p_lease: lease.id,
    p_operation: randomUUID(),
    p_kind: "note",
    p_language: "hi",
    p_words: "मैं शुक्रवार को भुगतान के बारे में बताऊँगा।",
    p_observed_at: new Date().toISOString(),
  }
})
after(() => {
  if (caseId)
    db(
      `update assignments set ended_at=clock_timestamp() where case_id='${caseId}' and ended_at is null`,
    )
})
test("bounded leases follow the current assignment and cannot be issued to another agent", async () => {
  assert.equal(lease.case_version, version())
  assert.equal(
    Date.parse(lease.expires_at) - Date.parse(lease.issued_at),
    8 * 3600000,
  )
  assert.equal(
    (await agent2.rpc("issue_field_lease", { p_case: caseId })).error?.code,
    "42501",
  )
  assert.equal(
    (await other.rpc("issue_field_lease", { p_case: caseId })).error?.code,
    "42501",
  )
})
test("field replay commits once and preserves original words", async () => {
  const first = await field(agent, call)
  const repeat = await field(agent, call)
  assert.equal(first.outcome, "accepted")
  assert.equal(repeat.activity_id, first.activity_id)
  assert.equal(repeat.replay, true)
  assert.equal(
    (await field(agent, { ...call, p_words: "Different words" })).outcome,
    "operation_conflict",
  )
  const records = await result(
    l2
      .from("activities")
      .select("kind,original_words,language")
      .eq("case_id", caseId),
  )
  assert.deepEqual(records, [
    { kind: "note", original_words: call.p_words, language: "hi" },
  ])
})
test("private original words stay outside the audit chain and borrower view", async () => {
  assert.deepEqual(
    await result(borrower.from("activities").select("*").eq("case_id", caseId)),
    [],
  )
  assert.deepEqual(
    await result(other.from("activities").select("*").eq("case_id", caseId)),
    [],
  )
  assert.equal(
    (await l1.from("activities").delete().eq("case_id", caseId)).error?.code,
    "42501",
  )
  const events = await result(
    l1.from("audit_events").select("*").eq("case_id", caseId),
  )
  assert.ok(events.some((item) => item.action === "field_activity"))
  assert.ok(!JSON.stringify(events).includes(call.p_words))
})
test("device location is coarse, visit-only and permission checked", async () => {
  const coords = { p_latitude: 10.12345, p_longitude: 30.12345, p_accuracy: 25 }
  const visit = {
    ...call,
    p_operation: randomUUID(),
    p_kind: "visit",
    ...coords,
  }
  assert.equal(
    (await field(agent, { ...visit, p_kind: "call" })).outcome,
    "invalid_location",
  )
  const attempt = await field(agent, visit)
  assert.equal(attempt.outcome, "accepted")
  assert.deepEqual(
    await result(
      l2
        .from("activities")
        .select("latitude_cell,longitude_cell,accuracy_m")
        .eq("id", attempt.activity_id)
        .single(),
    ),
    { latitude_cell: 10.12, longitude_cell: 30.12, accuracy_m: 25 },
  )
  db(`update contact_preferences set permitted=false where org_id='${org}' and purpose='field_location_evidence' and borrower_id=
    (select borrower_id from loan_accounts where id=(select account_id from cases where id='${caseId}'))`)
  try {
    assert.equal(
      (await field(agent, { ...visit, p_operation: randomUUID() })).outcome,
      "location_permission_missing",
    )
  } finally {
    db(`update contact_preferences set permitted=true where org_id='${org}' and purpose='field_location_evidence' and borrower_id=
      (select borrower_id from loan_accounts where id=(select account_id from cases where id='${caseId}'))`)
  }
})
test("expired or shifted leases fail safely", async () => {
  const leaseId = safeId(lease.id)
  db(
    `update field_leases set issued_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' where id='${leaseId}'`,
  )
  assert.equal(
    (await field(agent, { ...call, p_operation: randomUUID() })).outcome,
    "expired_lease",
  )
  lease = await rpc(agent, "issue_field_lease", { p_case: caseId })
  assert.notEqual(lease.id, leaseId)
  assert.equal(
    (
      await field(agent, {
        ...call,
        p_lease: lease.id,
        p_operation: randomUUID(),
        p_observed_at: new Date(Date.now() + 3600000).toISOString(),
      })
    ).outcome,
    "invalid_observed_time",
  )
  db(`update cases set updated_at=now() where id='${caseId}'`)
  assert.equal(
    (
      await field(agent, {
        ...call,
        p_lease: lease.id,
        p_operation: randomUUID(),
      })
    ).outcome,
    "stale_case",
  )
})
test("displaced agent cannot replay even a previously accepted operation", async () => {
  assert.equal((await assignment("agent2")).outcome, "reassigned")
  assert.equal((await field(agent, call)).outcome, "permission_denied")
  assert.deepEqual(
    await result(agent.from("activities").select("*").eq("case_id", caseId)),
    [],
  )
  assert.ok(
    (await result(agent2.from("activities").select("id").eq("case_id", caseId)))
      .length > 0,
  )
})
test("borrower promise validates date and amount, derives policy timezone and deduplicates", async () => {
  assert.equal(
    (
      await request(borrower, "promise", {
        amount_minor: "15",
        due_on: "2099-02-30",
      })
    ).outcome,
    "invalid_promise",
  )
  assert.equal(
    (
      await request(borrower, "promise", {
        amount_minor: "5000000000",
        due_on: future(),
      })
    ).outcome,
    "invalid_promise",
  )
  const body = { amount_minor: "25000", due_on: future() }
  const operation = randomUUID()
  const first = await request(borrower, "promise", body, operation)
  assert.equal(first.outcome, "accepted")
  assert.equal(
    (await request(borrower, "promise", body, operation)).record_id,
    first.record_id,
  )
  assert.equal(
    (
      await request(
        borrower,
        "promise",
        { ...body, amount_minor: "26000" },
        operation,
      )
    ).outcome,
    "operation_conflict",
  )
  latestPromise = safeId(
    (await request(borrower, "promise", { ...body, amount_minor: "27000" }))
      .record_id,
  )
  const records = await result(
    l2.from("promises").select("id,state,timezone").eq("case_id", caseId),
  )
  assert.deepEqual(records.map((row) => row.state).sort(), [
    "active",
    "superseded",
  ])
  assert.ok(records.every((item) => item.timezone === "Asia/Kolkata"))
})
test("overdue promises produce one routed manager review item", async () => {
  db(
    `update promises set due_at=now()-interval '1 second' where id='${latestPromise}'`,
  )
  for (let i = 0; i < 2; i++)
    assert.equal(
      db(`select riq_private.escalate_promise('${latestPromise}')`),
      "broken",
    )
  const items = await result(
    l2
      .from("work_items")
      .select("owner_id,reason")
      .eq("promise_id", latestPromise),
  )
  assert.deepEqual(items, [
    { owner_id: id("cedar/member/l2"), reason: "broken_promise" },
  ])
})
test("borrower dispute pauses Firewall and is routed to the scoped L2", async () => {
  const payload = {
    category: "balance",
    summary: "Synthetic borrower requests a source balance review.",
  }
  const operation = randomUUID()
  dispute = safeId(
    (await request(borrower, "dispute", payload, operation)).record_id,
  )
  assert.equal(
    (await request(borrower, "dispute", payload, operation)).record_id,
    dispute,
  )
  assert.equal(
    (await request(borrower, "dispute", payload)).outcome,
    "dispute_already_open",
  )
  const outcome = await rpc(l1, "request_recovery_action", {
    p_case: caseId,
    p_version: version(),
    p_operation: randomUUID(),
    p_channel: "sms",
    p_purpose: "repayment_reminder",
    p_template: "demo-v1",
  })
  assert.deepEqual(
    [outcome.decision, outcome.reason],
    ["REVIEW", "active_hold"],
  )
  const items = await result(
    l2.from("work_items").select("owner_id,reason").eq("dispute_id", dispute),
  )
  assert.deepEqual(items, [
    { owner_id: id("cedar/member/l2"), reason: "dispute_review" },
  ])
})
test("only scoped owner or L1 can resolve and remove the dispute hold", async () => {
  const parameters = { p_dispute: dispute, p_resolution: "source_reviewed" }
  assert.equal(
    (await rpc(other, "resolve_dispute", parameters)).outcome,
    "permission_denied",
  )
  assert.equal(
    (await rpc(borrower, "resolve_dispute", parameters)).outcome,
    "permission_denied",
  )
  assert.equal(
    (await rpc(l2, "resolve_dispute", parameters)).outcome,
    "resolved",
  )
  assert.equal(
    (await rpc(l2, "resolve_dispute", parameters)).outcome,
    "already_resolved",
  )
  const saved = await result(
    borrower
      .from("disputes")
      .select("state,resolution")
      .eq("id", dispute)
      .single(),
  )
  assert.deepEqual(saved, { state: "resolved", resolution: "source_reviewed" })
  assert.equal(
    db(`select hold_reason is null from case_inputs where case_id='${caseId}'`),
    "t",
  )
})
test("other tenants and unrelated borrowers cannot read or create requests", async () => {
  const borrower2 = await login(config, "cedar", "borrower2")
  for (const actor of [borrower2, other]) {
    assert.equal(
      (
        await request(actor, "dispute", {
          category: "other",
          summary: "denied",
        })
      ).outcome,
      "permission_denied",
    )
    assert.deepEqual(
      await result(actor.from("promises").select("*").eq("case_id", caseId)),
      [],
    )
    assert.deepEqual(
      await result(actor.from("disputes").select("*").eq("case_id", caseId)),
      [],
    )
  }
})
test("resolving a dispute preserves a separate trusted hold", async () => {
  db(`update case_inputs set hold_reason='hardship' where case_id='${caseId}'`)
  const incoming = await request(borrower, "dispute", {
    category: "identity",
    summary: "Synthetic record ownership query",
  })
  assert.equal(incoming.outcome, "accepted")
  const advanced = await rpc(l2, "resolve_dispute", {
    p_dispute: incoming.record_id,
    p_resolution: "source_reviewed",
  })
  assert.equal(advanced.outcome, "resolved")
  assert.equal(
    db(`select hold_reason from case_inputs where case_id='${caseId}'`),
    "hardship",
  )
})
