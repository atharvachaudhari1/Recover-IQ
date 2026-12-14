import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { runtime, db, login, id, envelope, record } from "./local-demo.mjs"
import { demoPolicy } from "./demo-policy.mjs"

const config = runtime()
const org = id("cedar")
const branch = id("cedar/branch1")
const portfolio = id("cedar/portfolio1")
const agentA = id("cedar/member/agent")
const agentB = id("cedar/member/agent2")
const prefix = randomUUID().replaceAll("-", "").slice(0, 12)
const stamp = (days = 7) => new Date(Date.now() + days * 86400000).toISOString()
let l1,
  peer,
  l2,
  agent,
  other,
  borrower,
  series = 0
let x, y, z, noPin
const testCases = []
async function result(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}
const rpc = (who, fn, params) => result(who.rpc(fn, params))
const uuid = (value) => {
  assert.match(value, /^[a-f0-9-]{36}$/i)
  return value
}
function evidence(caseId, extras = "") {
  db(`select riq_private.lock_org('${org}');
    insert into case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
    values('${org}','${uuid(caseId)}',4,200000,'400001','en',array['field'])
    on conflict(case_id) do nothing;
    ${extras}`)
}
async function fixtures(dpds, samePerson = false) {
  const seq = series++
  const rows = dpds.map((dpd, i) =>
    record(
      prefix + "A" + seq + "_" + i,
      prefix + "P" + seq + "_" + (samePerson ? 0 : i),
      String(dpd),
    ),
  )
  const batch = await rpc(
    l1,
    "import_cases",
    envelope("cedar", prefix + seq, rows),
  )
  const outcomes = await result(
    l1
      .from("intake_rows")
      .select("case_id,disposition")
      .eq("batch_id", batch)
      .order("row_no"),
  )
  assert.ok(outcomes.every((row) => row.disposition === "created"))
  const inserted = outcomes.map((row, i) => ({
    caseId: uuid(row.case_id),
    row: rows[i],
  }))
  testCases.push(...inserted.map((row) => row.caseId))
  return inserted
}
const ranked = (target, who = l1) =>
  result(who.from("ranked_cases").select("*").eq("id", target).maybeSingle())
const assess = (target) =>
  result(
    l1
      .from("risk_scores")
      .select("*")
      .eq("case_id", target)
      .order("scored_at", { ascending: false })
      .limit(1)
      .single(),
  )
const proposal = (cfg = demoPolicy) => ({
  p_org: org,
  p_branch: branch,
  p_portfolio: portfolio,
  p_config: cfg,
  p_expires: stamp(),
})
async function policy(cfg) {
  const version = await rpc(l1, "propose_policy", proposal(cfg))
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: version })).outcome,
    "activated",
  )
  return version
}
async function assign(target, who = l1, candidate, reason) {
  const version = +db(`select version from cases where id='${uuid(target)}'`)
  return rpc(who, "assign_case", {
    p_case: target,
    p_version: version,
    p_override: candidate,
    p_reason: reason,
  })
}
async function grantContact(target) {
  db(`insert into contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
    select a.org_id,a.borrower_id,ch,'repayment_reminder',true,now()+interval '2 days'
    from cases c join loan_accounts a on (a.org_id,a.id)=(c.org_id,c.account_id)
    cross join unnest(array['sms','email','whatsapp','call','visit']) ch
    where c.id='${uuid(target)}' on conflict do nothing;`)
}
function payload(target, channel = "sms") {
  const version = +db(`select version from cases where id='${uuid(target)}'`)
  return {
    p_case: target,
    p_version: version,
    p_channel: channel,
    p_purpose: "repayment_reminder",
    p_template: "demo-v1",
    p_operation: randomUUID(),
  }
}
const request = (data, who = l1) => rpc(who, "request_recovery_action", data)
const verify = (who = l1) => rpc(who, "verify_audit", { p_org: org })
const job = (action) =>
  db(`select id from outbox_jobs where action_id='${uuid(action)}'`)
const dispatch = (target) =>
  db(`select riq_private.simulate_dispatch('${uuid(target)}');`)

before(async () => {
  ;[l1, peer, l2, agent, other, borrower] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "l1peer"),
    login(config, "cedar", "l2"),
    login(config, "cedar", "agent"),
    login(config, "lotus", "l1"),
    login(config, "cedar", "borrower"),
  ])
  await policy(demoPolicy)
  ;[x, y, z, noPin] = await fixtures([90, 100, 110, 120])
  for (const item of [x, y, z]) evidence(item.caseId)
})
after(() => {
  if (testCases.length)
    db(`update assignments set ended_at=clock_timestamp()
    where ended_at is null and case_id in (${testCases.map((caseId) => "'" + uuid(caseId) + "'").join(",")})`)
})

test("01 deterministic model and deduplicated assessments", async () => {
  const first = await assess(x.caseId)
  db(`select riq_private.score_case('${x.caseId}')`)
  assert.deepEqual(await assess(x.caseId), first)
  assert.equal(first.score, 88)
})
test("02 inclusive band boundaries", async () => {
  await policy({
    ...demoPolicy,
    weights: {
      ...demoPolicy.weights,
      dpd: 100,
      missed_emi_count: 0,
      eligible_overdue_minor: 0,
      repayment_gap: 0,
      failed_promises: 0,
      verified_behavior: 0,
    },
    maxima: { ...demoPolicy.maxima, dpd: 100 },
  })
  const samples = await fixtures([39, 40, 64, 65])
  const data = await Promise.all(samples.map((a) => ranked(a.caseId)))
  assert.deepEqual(
    data.map((r) => [r.score, r.band]),
    [
      [39, "low"],
      [40, "medium"],
      [64, "medium"],
      [65, "high"],
    ],
  )
  assert.deepEqual(
    data.map((r) => r.lane),
    ["digital", "manager_review", "manager_review", "field"],
  )
  await policy(demoPolicy)
})
test("03 accepted source update recalculates score and advances case version", async () => {
  const [a] = await fixtures([12])
  const first = await ranked(a.caseId)
  await rpc(
    l1,
    "import_cases",
    envelope("cedar", prefix + "update", [
      { ...a.row, dpd: "91", source_version: "2" },
    ]),
  )
  const final = await ranked(a.caseId)
  assert.ok(
    final.score > first.score && final.case_version > first.case_version,
  )
  assert.equal(final.source_version, 2)
})
test("04 unknown evidence receives exactly neutral weight", async () => {
  const f = (await assess(noPin.caseId)).factors
  for (const name of [
    "missed_emi_count",
    "repayment_gap",
    "failed_promises",
    "verified_behavior",
  ])
    assert.deepEqual(
      [f[name].value, f[name].normalized, f[name].delta, f[name].evidence],
      [null, 0.5, 0, "missing_or_stale"],
    )
})
test("05 invalid policy is rejected", async () => {
  const { error } = await l1.rpc(
    "propose_policy",
    proposal({ ...demoPolicy, medium: 80, high: 20 }),
  )
  assert.equal(error?.code, "22023")
})
test("06 factors reproduce rounded score and signed baseline effects", async () => {
  const row = await assess(x.caseId)
  const sum = Object.values(row.factors).reduce((acc, f) => acc + f.points, 0)
  assert.equal(Math.round(sum), row.score)
  assert.equal(row.factors.dpd.delta, 30)
  assert.equal(row.factors.dpd.normalized, 1)
})
test("07 deterministic ranking and borrower privacy", async () => {
  const order = (who) =>
    who
      .from("ranked_cases")
      .select("id,score,dpd")
      .eq("org_id", org)
      .order("score", { ascending: false, nullsFirst: false })
      .order("dpd", { ascending: false })
      .order("id")
  const independentL1 = await login(config, "cedar", "l1")
  const [a, b, c] = await Promise.all([
    result(order(l1)),
    result(order(independentL1)),
    result(order(borrower)),
  ])
  assert.deepEqual(a, b)
  assert.deepEqual(c, [])
  const sorted = [...a].sort(
    (l, r) =>
      (r.score ?? -1) - (l.score ?? -1) ||
      r.dpd - l.dpd ||
      l.id.localeCompare(r.id),
  )
  assert.deepEqual(a, sorted)
})
test("08 independent default comparator and insufficient evidence", async () => {
  assert.equal((await ranked(x.caseId)).defaulted, true)
  assert.equal((await ranked(noPin.caseId)).defaulted, null)
  await policy({ ...demoPolicy, default_mode: "both", default_count: 5 })
  assert.equal((await ranked(x.caseId)).defaulted, false)
  await policy(demoPolicy)
})
test("09 holds change recommendations while retaining risk band", async () => {
  const current = await ranked(z.caseId)
  db(`update case_inputs set hold_reason='dispute' where case_id='${z.caseId}'`)
  const held = await ranked(z.caseId)
  assert.equal(held.band, current.band)
  assert.equal(held.lane, "manager_review")
  db(`update case_inputs set hold_reason=null where case_id='${z.caseId}'`)
})
test("10 scoped eligible candidates rank from actual coverage and workload", async () => {
  const list = () => rpc(l2, "allocation_candidates", { p_case: x.caseId })
  const [first, second] = await list()
  assert.equal(first.agent_id, agentB)
  assert.equal(second.agent_id, agentA)
  assert.equal(first.reasons.location, "missing_neutral")
  assert.equal(first.reasons.performance, "missing_neutral")
  db(`update case_inputs set location_cell='TEST-CELL',location_valid_until=now()+interval '1 hour' where case_id='${x.caseId}';
    update agent_profiles set location_cell='TEST-CELL',location_valid_until=now()+interval '1 hour',
      performance=0.9,performance_sample=30,performance_valid_until=now()+interval '1 hour'
    where membership_id='${agentA}';`)
  try {
    const [rankedAgent] = await list()
    assert.equal(rankedAgent.agent_id, agentA)
    assert.equal(rankedAgent.reasons.proximity_factor, 1)
    assert.equal(rankedAgent.reasons.performance_factor, 0.8)
  } finally {
    db(`update agent_profiles set location_cell=null,location_valid_until=null,performance=null,
      performance_sample=0,performance_valid_until=null where membership_id='${agentA}';`)
  }
  db(
    `update agent_profiles set languages=array['hi'] where membership_id='${agentB}'`,
  )
  try {
    assert.deepEqual(
      (await list()).map((row) => row.agent_id),
      [agentA],
    )
  } finally {
    db(
      `update agent_profiles set languages=array['en','hi'] where membership_id='${agentB}'`,
    )
  }
})
test("11 maximum workload excludes candidates", async () => {
  const [heavy] = await fixtures([90])
  evidence(
    heavy.caseId,
    `update case_inputs set effort=3 where case_id='${heavy.caseId}';`,
  )
  const list = await rpc(l1, "allocation_candidates", { p_case: heavy.caseId })
  assert.deepEqual(
    list.map((row) => row.agent_id),
    [agentB],
  )
  assert.equal(list[0].capacity, 3)
})
test("12 concurrent assignments serialize across different cases", async () => {
  const entries = await fixtures([90, 90])
  for (const a of entries)
    evidence(
      a.caseId,
      `update case_inputs set effort=3 where case_id='${a.caseId}';`,
    )
  const calls = await Promise.all(
    entries.map((a, i) =>
      assign(a.caseId, i === 0 ? l1 : peer, agentB, "Capacity contention test"),
    ),
  )
  assert.deepEqual(calls.map((a) => a.outcome).sort(), [
    "assigned",
    "override_candidate_ineligible",
  ])
  assert.equal(
    db(
      `select sum(effort) from assignments where agent_id='${agentB}' and ended_at is null`,
    ),
    "3",
  )
  // Release only the unique synthetic test fixture's assignment.
  for (const a of entries)
    db(
      `update assignments set ended_at=clock_timestamp() where case_id='${a.caseId}' and ended_at is null`,
    )
})
test("13 reassignment revokes access on the existing agent session", async () => {
  assert.equal(
    (await assign(x.caseId, l1, agentA, "Synthetic first allocation")).outcome,
    "assigned",
  )
  assert.ok(await ranked(x.caseId, agent))
  assert.equal(
    (await assign(x.caseId, l1, agentB, "Synthetic replacement")).outcome,
    "reassigned",
  )
  assert.equal(await ranked(x.caseId, agent), null)
  assert.equal(
    await db(
      `select count(*) from assignments where case_id='${x.caseId}' and ended_at is null`,
    ),
    "1",
  )
})
test("14 no qualifying agent creates a single actionable review item", async () => {
  assert.equal((await assign(noPin.caseId)).outcome, "no_qualified_agent")
  assert.equal((await assign(noPin.caseId)).outcome, "no_qualified_agent")
  assert.equal(
    (
      await result(
        l2.from("work_items").select("*").eq("case_id", noPin.caseId),
      )
    ).length,
    1,
  )
})
test("15 unauthorized and tenant-crossing assignments are denied", async () => {
  assert.equal((await assign(y.caseId, other)).outcome, "permission_denied")
  assert.equal((await assign(y.caseId, agent)).outcome, "permission_denied")
  assert.equal(
    (
      await assign(
        y.caseId,
        l1,
        id("lotus/member/agent"),
        "Cross tenant candidate",
      )
    ).outcome,
    "override_candidate_ineligible",
  )
})
test("16 only qualified managers can override, with a reason", async () => {
  assert.equal(
    (await assign(y.caseId, l2, agentA, "Unauthorized override")).outcome,
    "override_not_authorized",
  )
  assert.equal(
    (await assign(y.caseId, l1, agentA)).outcome,
    "override_reason_required",
  )
  assert.equal(
    (await assign(y.caseId, l1, agentA, "Safe synthetic override marker"))
      .outcome,
    "assigned",
  )
})
test("17 contact window includes start and excludes end in configured timezone", () => {
  // 09:00–17:00 Asia/Kolkata becomes 03:30–11:30 UTC.
  assert.equal(
    db(`select string_agg(riq_private.in_contact_window(
    '{"timezone":"Asia/Kolkata","start_minute":540,"end_minute":1020}', x)::int::text,',')
    from unnest(array['2026-01-01 03:29:59Z','2026-01-01 03:30:00Z',
       '2026-01-01 11:29:59Z','2026-01-01 11:30:00Z']::timestamptz[]) x;`),
    "0,1,1,0",
  )
})
test("18 channel plus cross-channel limits apply across one borrower's loans", async () => {
  const [a, b] = await fixtures([80, 90], true)
  await grantContact(a.caseId)
  assert.equal((await request(payload(a.caseId))).decision, "ALLOW")
  assert.equal((await request(payload(b.caseId))).reason, "channel_limit")
  assert.equal((await request(payload(b.caseId, "email"))).decision, "ALLOW")
  assert.equal(
    (await request(payload(a.caseId, "whatsapp"))).reason,
    "cross_channel_limit",
  )
})
test("19 concurrent reservations cannot exceed cap", async () => {
  const [a] = await fixtures([80])
  await grantContact(a.caseId)
  const responses = await Promise.all([
    request(payload(a.caseId)),
    request(payload(a.caseId), peer),
  ])
  assert.deepEqual(responses.map((r) => r.decision).sort(), ["ALLOW", "DENY"])
  assert.equal(
    responses.find((r) => r.decision === "DENY").reason,
    "channel_limit",
  )
})
test("20 expired policy fails closed and hides stale effective score", async () => {
  const current = db(
    `select id from policy_versions where org_id='${org}' and branch_id='${branch}' and state='active'`,
  )
  db(
    `update policy_versions set expires_at=created_at+interval '1 microsecond' where id='${uuid(current)}'`,
  )
  try {
    assert.equal((await request(payload(y.caseId))).reason, "no_active_policy")
    assert.equal((await ranked(y.caseId)).score, null)
  } finally {
    await policy(demoPolicy)
  }
})
test("21 dispatch denies revoked memberships and displaced agents", async () => {
  const [a] = await fixtures([80])
  await grantContact(a.caseId)
  const manager = await request(payload(a.caseId), peer)
  const member = id("cedar/member/l1peer")
  db(`update memberships set active=false where id='${member}'`)
  try {
    assert.equal(dispatch(job(manager.action_id)), "blocked")
    assert.equal(
      (await request(payload(a.caseId), peer)).reason,
      "permission_denied",
    )
  } finally {
    db(`update memberships set active=true where id='${member}'`)
  }
  assert.equal(
    (await request(payload(x.caseId), agent)).reason,
    "permission_denied",
  )
})
test("22 blocked and review decisions create no dispatch jobs", async () => {
  const [a] = await fixtures([80])
  const denied = await request(payload(a.caseId))
  assert.equal(denied.reason, "contact_permission_missing")
  evidence(
    a.caseId,
    `update case_inputs set hold_reason='review' where case_id='${a.caseId}';`,
  )
  const held = await request(payload(a.caseId))
  assert.equal(held.decision, "REVIEW")
  assert.equal(job(denied.action_id), "")
  assert.equal(job(held.action_id), "")
})
test("23 policy activation between reserve and dispatch blocks the job", async () => {
  const [a] = await fixtures([80])
  await grantContact(a.caseId)
  const allowed = await request(payload(a.caseId))
  assert.equal(allowed.decision, "ALLOW")
  await policy(demoPolicy)
  const queued = job(allowed.action_id)
  assert.equal(dispatch(queued), "blocked")
  assert.equal(
    db(`select reason from outbox_jobs where id='${queued}'`),
    "policy_changed",
  )
})
test("24 exact retry reuses its action and simulation is once only", async () => {
  const [a] = await fixtures([80])
  await grantContact(a.caseId)
  const original = payload(a.caseId)
  const first = await request(original)
  const retry = await request(original)
  assert.equal(retry.action_id, first.action_id)
  assert.equal(retry.replay, true)
  assert.equal(
    (await request({ ...original, p_channel: "email" })).reason,
    "operation_conflict",
  )
  const queued = job(first.action_id)
  assert.equal(dispatch(queued), "simulated")
  const simulatedAt = db(
    `select dispatched_at from recovery_actions where id='${first.action_id}'`,
  )
  assert.equal(dispatch(queued), "simulated")
  assert.equal(
    db(
      `select dispatched_at from recovery_actions where id='${first.action_id}'`,
    ),
    simulatedAt,
  )
})
test("25 independent policy approver and stale proposal rejection", async () => {
  const p = await rpc(l1, "propose_policy", proposal())
  const sibling = await rpc(l1, "propose_policy", proposal())
  assert.equal(
    (await rpc(l1, "approve_policy", { p_id: p })).outcome,
    "self_approval",
  )
  assert.equal(
    (await other.rpc("approve_policy", { p_id: p })).error?.code,
    "42501",
  )
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: p })).outcome,
    "activated",
  )
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: sibling })).outcome,
    "stale_proposal",
  )
})
test("26 local audit chain integrity and tenant authorization", async () => {
  const verified = await verify()
  assert.equal(verified.valid, true)
  assert.equal(verified.mode, "local")
  assert.ok(verified.events > 0)
  assert.equal(
    (await other.rpc("verify_audit", { p_org: org })).error?.code,
    "42501",
  )
})
test("27 concurrent audit appends preserve sequence and links", async () => {
  const before = (await verify()).events
  await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      rpc(i % 2 === 0 ? l1 : peer, "propose_policy", proposal()),
    ),
  )
  const after = await verify()
  assert.equal(after.events, before + 8)
  assert.equal(after.valid, true)
})
test("28 direct modification and deletion denied", async () => {
  assert.ok(
    (
      await l1
        .from("audit_events")
        .update({ outcome: "tampered" })
        .eq("org_id", org)
    ).error,
  )
  assert.ok((await l1.from("audit_events").delete().eq("org_id", org)).error)
})
test("29 modified event, broken link and wrong sequence detected", () => {
  for (const tamper of [
    "outcome='edited'",
    "prev_hash=repeat('f',64)",
    "seq=seq+10000000",
  ]) {
    assert.equal(
      db(`begin; update audit_events set ${tamper} where org_id='${org}' and seq=1;
      select riq_private.verify_chain('${org}')->>'valid'; rollback;`),
      "false",
    )
  }
})
test("30 audit payload excludes borrower identity, credentials and override narratives", () => {
  assert.equal(
    db(`select count(*) from audit_events e where e.org_id='${org}' and
    (row_to_json(e)::text like '%${prefix}%' or row_to_json(e)::text like '%Synthetic override marker%'
      or row_to_json(e)::text like '%@example.test%' or row_to_json(e)::text like '%400001%')`),
    "0",
  )
})
