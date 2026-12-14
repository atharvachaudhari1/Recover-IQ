import { before, test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID, generateKeyPairSync } from "node:crypto"
import { db, envelope, id, login, record, runtime } from "./local-demo.mjs"
import { checkCheckpoint, sealCheckpoint } from "./audit-checkpoint.mjs"

const config = runtime(),
  org = id("cedar"),
  branch = id("cedar/branch1"),
  portfolio = id("cedar/portfolio1")
const mark = randomUUID().replaceAll("-", "").slice(0, 12)
const assumptions = {
  digital_success_pct: 100,
  field_success_pct: 100,
  recovery_pct: 40,
  digital_cost_minor: 100,
  field_cost_minor: 1000,
  field_effort_capacity: 0,
  days: 1,
}
let l1, l2, peer, borrower, other, exec, caseId, altCase, policy, run
async function result(query) {
  const { data, error } = await query
  assert.ifError(error)
  return data
}
const rpc = (actor, fn, args) => result(actor.rpc(fn, args))
const scope = { p_org: org, p_branch: branch, p_portfolio: portfolio }
const safeId = (value) => {
  assert.match(value, /^[a-f0-9-]{36}$/)
  return value
}
const expire = () => new Date(Date.now() + 12 * 86400000).toISOString()
async function intake(suffix, person) {
  const batch = await rpc(
    l1,
    "import_cases",
    envelope("cedar", mark + suffix, [record(mark + suffix, person, "91")]),
  )
  return safeId(
    (
      await result(
        l1.from("intake_rows").select("case_id").eq("batch_id", batch).single(),
      )
    ).case_id,
  )
}
const counts = () =>
  db(`select concat_ws(':',(select count(*) from cases),(select count(*) from recovery_actions),
  (select count(*) from outbox_jobs),(select count(*) from assignments),(select count(*) from payment_postings),(select count(*) from audit_events));`)
const snapshot = (target) =>
  result(
    l1
      .from("ranked_cases")
      .select("score,lane,case_version")
      .eq("id", target)
      .single(),
  )
before(async () => {
  ;[l1, l2, peer, borrower, other, exec] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "l2"),
    login(config, "cedar", "l1peer"),
    login(config, "cedar", "borrower"),
    login(config, "lotus", "l1"),
    login(config, "cedar", "executive"),
  ])
  caseId = await intake("A", "P001")
  altCase = await intake("B", mark + "B")
  db(`insert into case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
    values('${org}','${altCase}',4,150000,'400001','en',array['field']);
    insert into contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
    select org_id,borrower_id,ch,'repayment_reminder',true,now()+interval '2 days'
    from loan_accounts cross join unnest(array['sms','visit']) ch where account_ref=upper('${mark}B');`)
  policy = await result(
    l1
      .from("policy_versions")
      .select("id,config")
      .eq("org_id", org)
      .eq("branch_id", branch)
      .eq("portfolio_id", portfolio)
      .eq("state", "active")
      .single(),
  )
})
test("strategy simulation freezes scoped balances and reproduces outcomes without operational writes", async () => {
  const before = counts()
  run = await rpc(l1, "run_strategy_simulation", {
    ...scope,
    p_seed: 71,
    p_assumptions: assumptions,
  })
  const saved = await result(
    l1
      .from("strategy_runs")
      .select("results,snapshot_hash,mode")
      .eq("id", run)
      .single(),
  )
  assert.equal(saved.mode, "simulation")
  assert.match(saved.snapshot_hash, /^[a-f0-9]{64}$/)
  assert.deepEqual(
    await rpc(l1, "replay_strategy_simulation", { p_run: run }),
    saved.results,
  )
  assert.ok(Number(saved.results.digital_first.estimated_recovered_minor) > 0)
  assert.equal(saved.results.field_first.field_visits, 0)
  assert.ok(saved.results.field_first.capacity_review >= 1)
  assert.equal(counts(), before)
})
test("simulation rejects invalid assumptions, foreign access, and direct snapshot reads", async () => {
  assert.equal(
    (
      await l1.rpc("run_strategy_simulation", {
        ...scope,
        p_seed: 71,
        p_assumptions: { ...assumptions, recovery_pct: 101 },
      })
    ).error?.code,
    "22023",
  )
  assert.equal(
    (await other.rpc("replay_strategy_simulation", { p_run: run })).error?.code,
    "42501",
  )
  assert.ok(
    (await l1.from("strategy_runs").select("snapshot").eq("id", run)).error,
  )
  assert.deepEqual(
    await result(borrower.from("strategy_runs").select("id").eq("id", run)),
    [],
  )
})
test("support is human-reviewed and holds actions without increasing priority", async () => {
  const original = await snapshot(caseId)
  const params = {
    p_case: caseId,
    p_op: randomUUID(),
    p_language: "mr",
    p_words: "माझे उत्पन्न पुढील आठवड्यात येईल.",
    p_circumstance: "income_timing",
  }
  const request = await rpc(borrower, "file_support_request", params)
  assert.equal(request.outcome, "pending_review")
  assert.equal(
    (await rpc(borrower, "file_support_request", params)).id,
    request.id,
  )
  const held = await snapshot(caseId)
  assert.equal(held.score, original.score)
  assert.equal(held.lane, "manager_review")
  const actions = await rpc(l1, "request_recovery_action", {
    p_case: caseId,
    p_version: held.case_version,
    p_operation: randomUUID(),
    p_channel: "sms",
    p_purpose: "repayment_reminder",
    p_template: "demo-v1",
  })
  assert.equal(actions.decision, "REVIEW")
  const pending = (await rpc(borrower, "support_status", { p_case: caseId }))[0]
  assert.equal(pending.original_words, params.p_words)
  assert.equal(pending.approved_option, null)
  assert.ok(!Object.hasOwn(pending, "suggested_option"))
  assert.equal(
    (
      await rpc(other, "review_support_request", {
        p_id: request.id,
        p_approve: true,
      })
    ).outcome,
    "permission_denied",
  )
  assert.equal(
    (
      await rpc(l2, "review_support_request", {
        p_id: request.id,
        p_approve: true,
      })
    ).outcome,
    "approved",
  )
  const approved = (
    await rpc(borrower, "support_status", { p_case: caseId })
  )[0]
  assert.equal(approved.approved_option, "request_date_discussion")
  assert.equal((await snapshot(caseId)).score, original.score)
})
test("support does not override other holds or allow self-approval", async () => {
  db(`update case_inputs set hold_reason='review' where case_id='${altCase}'`)
  const request = await rpc(l1, "file_support_request", {
    p_case: altCase,
    p_op: randomUUID(),
    p_language: "en",
    p_words: "Synthetic hardship evidence",
    p_circumstance: "unexpected_expense",
  })
  assert.equal(
    (
      await rpc(l1, "review_support_request", {
        p_id: request.id,
        p_approve: true,
      })
    ).outcome,
    "independent_review_required",
  )
  assert.equal(
    (
      await rpc(peer, "review_support_request", {
        p_id: request.id,
        p_approve: false,
      })
    ).outcome,
    "declined",
  )
  assert.equal((await snapshot(altCase)).lane, "manager_review")
})
test("mood counts distinct people, suppresses small cells and remains separate from scoring", async () => {
  const fixtures = []
  const state = "Region " + mark
  for (let i = 0; i < 4; i++) {
    const person = mark + "M" + i
    const target = await intake("M" + i, person)
    fixtures.push(target)
    db(`insert into borrower_geo(org_id,borrower_id,state_name,city_name,sentiment_permitted)
      select org_id,id,'${state}','${i === 3 ? "Small ward" : "Three-person ward"}',true
      from borrowers where org_id='${org}' and source_key=upper('${person}');`)
  }
  const repeated = await intake("MX", mark + "M0")
  async function note(target, label, minutes) {
    const activity = safeId(
      db(`insert into activities(org_id,case_id,actor_id,kind,language,original_words,observed_at)
      values('${org}','${target}','${id("cedar/member/agent")}','note','hi','Synthetic originally typed report',now()-interval '${minutes} minutes')
      returning id;`),
    )
    await rpc(l2, "review_repayment_mood", {
      p_activity: activity,
      p_label: label,
    })
  }
  const first = await snapshot(fixtures[0])
  await note(fixtures[0], "negative", 10)
  await note(repeated, "positive", 1)
  await note(fixtures[1], "positive", 1)
  await note(fixtures[2], "negative", 1)
  await note(fixtures[3], "positive", 1)
  const region = (
    await rpc(exec, "regional_mood", { p_org: org, p_days: 30 })
  ).filter((item) => item.state === state)
  assert.equal(region.length, 2)
  assert.deepEqual(
    region.map((item) => [item.city, item.reviewed, item.mood]),
    [
      [null, 4, "positive"],
      ["Three-person ward", 3, "positive"],
    ],
  )
  assert.equal(
    (await rpc(l2, "individual_mood", { p_case: fixtures[0] })).label,
    "positive",
  )
  assert.deepEqual(await snapshot(fixtures[0]), first)
  assert.equal(
    (await borrower.rpc("regional_mood", { p_org: org, p_days: 30 })).error
      ?.code,
    "42501",
  )
  assert.equal(
    (await other.rpc("regional_mood", { p_org: org, p_days: 30 })).error?.code,
    "42501",
  )
  await note(fixtures[1],"unknown",0)
  const revised=(await rpc(exec,"regional_mood",{p_org:org,p_days:30}))
    .find(item=>item.state===state && item.city==="Three-person ward")
  assert.equal(revised.mood,"insufficient_data")
  assert.equal(revised.reviewed,null)
})
test("learning computes candidate evidence and uses independent activation and rollback", async () => {
  const candidate = {
    ...policy.config,
    medium: 41,
    weights: { ...policy.config.weights, dpd: 70 },
  }
  const stats = await rpc(l1, "evaluate_learning", {
    ...scope,
    p_config: candidate,
  })
  assert.equal(stats.base_policy_id, policy.id)
  assert.ok(stats.sample_size > 0)
  assert.ok(stats.changed_priority > 0)
  const created = await rpc(l1, "propose_learning", {
    ...scope,
    p_config: candidate,
    p_expires: expire(),
  })
  const persisted = await result(
    l1
      .from("policy_evaluations")
      .select("summary")
      .eq("proposal_id", created)
      .single(),
  )
  assert.equal(persisted.summary.sample_hash, stats.sample_hash)
  assert.equal(
    (await rpc(l1, "approve_policy", { p_id: created })).outcome,
    "self_approval",
  )
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: created })).outcome,
    "activated",
  )
  const restored = await rpc(l1, "propose_rollback", {
    p_version: policy.id,
    p_expires: expire(),
  })
  assert.notEqual(restored, policy.id)
  assert.equal(
    (await rpc(peer, "approve_policy", { p_id: restored })).outcome,
    "activated",
  )
  assert.deepEqual(
    (
      await result(
        l1.from("policy_versions").select("config").eq("id", restored).single(),
      )
    ).config,
    policy.config,
  )
})
test("independent checkpoint detects changed manifest, untrusted signature and wrong chain prefix", async () => {
  const keys = generateKeyPairSync("ed25519"),
    otherKey = generateKeyPairSync("ed25519")
  const bundle = sealCheckpoint(org, keys.privateKey)
  assert.deepEqual(checkCheckpoint(bundle, keys.publicKey), {
    signature_valid: true,
    prefix_matches: true,
    local_chain_valid: true,
  })
  assert.equal(
    checkCheckpoint(bundle, otherKey.publicKey).signature_valid,
    false,
  )
  assert.equal(
    checkCheckpoint(
      { ...bundle, manifest: { ...bundle.manifest, hash: "f".repeat(64) } },
      keys.publicKey,
    ).signature_valid,
    false,
  )
  const probe = await rpc(l1, "compare_audit_checkpoint", {
    p_org: org,
    p_seq: Number(bundle.manifest.sequence),
    p_hash: "f".repeat(64),
  })
  assert.equal(probe.prefix_matches, false)
  assert.equal(
    (
      await other.rpc("compare_audit_checkpoint", {
        p_org: org,
        p_seq: Number(bundle.manifest.sequence),
        p_hash: bundle.manifest.hash,
      })
    ).error?.code,
    "42501",
  )
})
