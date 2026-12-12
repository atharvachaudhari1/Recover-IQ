import { test, before } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readdirSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import {
  runtime,
  login,
  db,
  id,
  record,
  envelope,
  options,
} from "./local-demo.mjs"

const config = runtime()
const run = randomUUID().replaceAll("-", "")
let l1, l2, agent, borrower, other, caseId, secondCase, peer
const rowsOf = async (query) => {
  const { data, error } = await query
  assert.ifError(error)
  return data
}
const byCase = (client, caseId) =>
  rowsOf(client.from("case_directory").select("*").eq("id", caseId))
const input = (label, rows) => envelope("cedar", run + label, rows)
const send = async (client, args) => rowsOf(client.rpc("import_cases", args))
const results = async (batch) =>
  rowsOf(
    l1.from("intake_rows").select("*").eq("batch_id", batch).order("row_no"),
  )
function seededCase(ref) {
  assert.ok(["A001", "A003"].includes(ref))
  return db(
    `select c.id from cases c join loan_accounts a on a.id=c.account_id where a.org_id='${id("cedar")}' and a.account_ref='${ref}'`,
  )
}
before(async () => {
  ;[l1, l2, agent, borrower, other, peer] = await Promise.all([
    login(config, "cedar", "l1"),
    login(config, "cedar", "l2"),
    login(config, "cedar", "agent"),
    login(config, "cedar", "borrower"),
    login(config, "lotus", "l1"),
    login(config, "cedar", "l1peer"),
  ])
  caseId = seededCase("A001")
  secondCase = seededCase("A003")
  assert.match(caseId, /^[a-f0-9-]{36}$/)
})
test("01 independent authorized sessions see the same canonical ID", async () => {
  for (const client of [l1, l2])
    assert.equal((await byCase(client, caseId))[0].id, caseId)
})
test("02 organization boundary protects reads, history and writes", async () => {
  assert.deepEqual(await byCase(other, caseId), [])
  assert.deepEqual(
    await rowsOf(other.from("case_history").select("id").eq("case_id", caseId)),
    [],
  )
  assert.ok(
    (await other.from("cases").update({ status: "open" }).eq("id", caseId))
      .error,
  )
  assert.ok(
    (await other.rpc("import_cases", input("foreign", [record(run, "P001")])))
      .error,
  )
})
test("03 agents read only assigned cases", async () => {
  assert.equal((await byCase(agent, caseId)).length, 1)
  assert.deepEqual(await byCase(agent, secondCase), [])
})
test("04 borrower access follows explicit borrower ownership", async () => {
  assert.equal((await byCase(borrower, caseId)).length, 1)
  assert.deepEqual(await byCase(borrower, secondCase), [])
})
test("05 clients cannot grant a role or cross a manager scope", async () => {
  assert.ok(
    (
      await agent
        .from("memberships")
        .update({ role: "l1" })
        .eq("id", id("cedar/member/agent"))
    ).error,
  )
  assert.ok(
    (await agent.rpc("import_cases", input("role", [record(run, "P001")])))
      .error,
  )
  const unauthorized = {
    ...input("scope", [record(run, "P001")]),
    p_branch: id("cedar/branch2"),
    p_portfolio: id("cedar/portfolio2"),
  }
  assert.ok((await peer.rpc("import_cases", unauthorized)).error)
})
test("06 repeat import and normalized duplicate preserve case identity", async () => {
  const ref = run + "06",
    payload = input("06", [record(ref, "P001")])
  const batch = await send(l1, payload)
  assert.equal(await send(l1, payload), batch)
  const [first] = await results(batch)
  const [repeated] = await results(
    await send(
      l1,
      input("06b", [record(" " + ref.toUpperCase() + " ", "P001")]),
    ),
  )
  assert.equal(first.case_id, repeated.case_id)
  assert.equal(repeated.disposition, "duplicate")
})
test("07 simultaneous independent sessions import one account", async () => {
  const rows = [record(run + "07", "P002")]
  const batches = await Promise.all([
    send(peer, input("07a", rows)),
    send(l1, input("07b", rows)),
  ])
  const [a, b] = await Promise.all(batches.map(results))
  assert.equal(a[0].case_id, b[0].case_id)
  assert.deepEqual([a[0].disposition, b[0].disposition].sort(), [
    "created",
    "duplicate",
  ])
})
test("08 two loans held by one borrower remain distinct", async () => {
  const rows = await results(
    await send(
      l1,
      input("08", [record(run + "08a", "P004"), record(run + "08b", "P004")]),
    ),
  )
  assert.equal(rows.length, 2)
  assert.notEqual(rows[0].case_id, rows[1].case_id)
})
test("09 malformed rows coexist with valid records", async () => {
  const rows = await results(
    await send(
      l1,
      input("09", [record(run + "09", "P001"), record("bad", "P003", "-5")]),
    ),
  )
  assert.deepEqual(
    rows.map((r) => r.disposition),
    ["created", "invalid_fields"],
  )
  assert.equal(rows[1].case_id, null)
})
test("10 reused key rejects changed content despite identical claimed file digest", async () => {
  const payload = input("10", [record(run + "10", "P001")])
  await send(l1, payload)
  assert.equal(
    (
      await l1.rpc("import_cases", {
        ...payload,
        p_rows: [record(run + "10", "P001", "90")],
      })
    ).error?.code,
    "23505",
  )
})
test("11 stale, divergent and financial changes preserve accepted state", async () => {
  const ref = run + "11"
  await send(l1, input("11a", [record(ref, "P001")]))
  const rows = await results(
    await send(
      l1,
      input("11b", [
        record(ref, "P001", "40", "2"),
        record(ref, "P001", "32", "1"),
        record(ref, "P001", "42", "2"),
        { ...record(ref, "P001", "40", "3"), opening_due_minor: "1" },
      ]),
    ),
  )
  assert.deepEqual(
    rows.map((r) => r.disposition),
    ["updated", "stale", "version_conflict", "identity_or_balance_conflict"],
  )
  const [saved] = await byCase(l1, rows[0].case_id)
  assert.equal(saved.dpd, 40)
  assert.equal(saved.opening_due_minor, 125000)
  assert.equal(saved.status, "open")
})
test("12 unauthenticated REST access and direct authenticated writes denied", async () => {
  const anon = createClient(config.url, config.key, options)
  assert.ok((await anon.from("case_directory").select("*")).error)
  assert.ok(
    (
      await l1
        .from("case_history")
        .insert({
          org_id: id("cedar"),
          case_id: caseId,
          event_type: "created",
          source_version: 1,
        })
    ).error,
  )
})
test("13 revocation applies to already authenticated requests", async () => {
  const member = id("cedar/member/l1peer")
  try {
    db(`update memberships set active=false where id='${member}'`)
    assert.deepEqual(await byCase(peer, caseId), [])
    assert.ok(
      (await peer.rpc("import_cases", input("revoked", [record(run, "P001")])))
        .error,
    )
  } finally {
    db(`update memberships set active=true where id='${member}'`)
  }
})
test("14 protected borrower fields denied via direct REST for all five roles", async () => {
  assert.ok(Number(db("select count(*) from borrower_private")) >= 2)
  for (const client of [
    l1,
    l2,
    agent,
    borrower,
    await login(config, "cedar", "executive"),
  ]) {
    assert.ok(
      (await client.from("borrower_private").select("encrypted_details")).error,
    )
  }
})
test("15 clean migration inventory, same-org FKs and enabled RLS", () => {
  assert.equal(
    db("select count(*) from supabase_migrations.schema_migrations"),
    String(readdirSync("supabase/migrations").filter((file) => file.endsWith(".sql")).length),
  )
  assert.equal(
    db(
      "select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity",
    ),
    db("select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'"),
  )
  const rejected = db(`do $$begin
    begin update assignments set agent_id='${id("lotus/member/agent")}' where case_id='${caseId}';
      raise exception 'cross-organization update unexpectedly accepted';
    exception when foreign_key_violation then null;
    end;
  end$$;`)
  assert.equal(rejected, "")
})
