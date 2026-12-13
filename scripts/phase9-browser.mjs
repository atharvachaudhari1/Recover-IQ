import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { db as localDb, id, login, runtime } from "./local-demo.mjs"
import { sandboxBody, signedSandboxEvent } from "./payment-sandbox.mjs"

async function signIn(browser, url, role, identity, fixture) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  let cloudRequests = 0
  context.on("request", (request) => {
    if (fixture.origin && request.url().startsWith(fixture.origin + "/"))
      cloudRequests++
  })
  if (fixture.origin)
    await context.route("http://127.0.0.1:55321/**", (route) => route.abort())
  await page.goto(url + "/sign-in")
  await page
    .getByLabel("Email", { exact: true })
    .fill("cedar." + identity + "@example.test")
  await page.getByLabel("Password").fill(fixture.password(identity))
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL(url + "/" + role)
  if (fixture.origin)
    assert.ok(cloudRequests > 0, "Sign-in must use the cloud endpoint.")
  return { context, page }
}

const result = async (request) => {
  const { data, error } = await request
  assert.ifError(error)
  return data
}

export async function checkPhase9Browser(
  browser,
  url,
  fixture = {
    db: localDb,
    staff: () => login(runtime(), "cedar", "l1"),
    password: () => readFileSync(".env.demo.local", "utf8").trim(),
    settle: (intent) => signedSandboxEvent(JSON.stringify(sandboxBody(intent))),
  },
) {
  const { db } = fixture
  const token = randomUUID().replaceAll("-", "").slice(0, 18)
  const client = await fixture.staff()
  const org = id("cedar")
  const scope = {
    p_org: org,
    p_branch: id("cedar/branch1"),
    p_portfolio: id("cedar/portfolio1"),
  }
  const summary = () => result(client.rpc("operations_summary", scope))
  const initial = await summary()
  let manager, portal, agent, activeAssignment
  try {
    manager = await signIn(browser, url, "l1", "l1", fixture)
    portal = await signIn(browser, url, "borrower", "borrower", fixture)
    await manager.page.getByRole("link", { name: "Case intake" }).click()
    await manager.page
      .getByLabel("Branch and portfolio")
      .selectOption({ label: "Branch 1 / Portfolio 1" })
    const csv = [
      "account_ref,borrower_ref,dpd,opening_due_minor,currency,source_version",
      "R" + token + "A,P001,110,281300,INR,1",
      "R" + token + "B,Q" + token + ",8,48700,INR,1",
      "R" + token + "C,Q" + token + ",92,86000,INR,1",
    ].join("\n")
    await manager.page.getByLabel("CSV file").setInputFiles({
      name: "synthetic-" + token + ".csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    })
    await manager.page
      .getByRole("heading", { name: /Preview.*3 rows/ })
      .waitFor()
    await manager.page.getByRole("button", { name: "Import records" }).click()
    await manager.page.getByRole("heading", { name: "Row results" }).waitFor()
    const batches = await result(
      client
        .from("intake_batches")
        .select("id")
        .eq("org_id", org)
        .order("created_at", { ascending: false })
        .limit(1),
    )
    const rows = await result(
      client
        .from("intake_rows")
        .select("case_id,disposition")
        .eq("batch_id", batches[0].id)
        .order("row_no"),
    )
    assert.equal(rows.length, 3)
    const [high, low, probe] = rows.map((row) => row.case_id)
    assert.ok(high && low && probe && new Set([high, low, probe]).size === 3)
    assert.equal(
      db(
        `select count(*) from public.borrowers where org_id='${org}' and source_key='Q${token.toUpperCase()}';`,
      ),
      "1",
    )
    const risk = async () => {
      const ranked = await result(
        client
          .from("ranked_cases")
          .select("id,score,lane,dpd")
          .in("id", [high, low])
          .order("score", { ascending: false }),
      )
      assert.equal(ranked[0].id, high)
      assert.equal(ranked[1].id, low)
      assert.ok(ranked[0].score > ranked[1].score)
      return ranked
    }
    await risk()
    const after = await summary()
    assert.equal(after.cases, initial.cases + 3)
    assert.equal(
      BigInt(after.opening_minor),
      BigInt(initial.opening_minor) + 416000n,
    )

    // Trusted operational attributes enter through the privileged fixture path. L1 creates and assigns cases through the app.
    db(`insert into public.case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
      values('${org}','${high}',4,210000,'400001','en',array['field']),
        ('${org}','${probe}',4,86000,'400001','en',array['field']);
      select riq_private.score_case('${high}'); select riq_private.score_case('${probe}');`)
    const candidates = (target = high) =>
      result(client.rpc("allocation_candidates", { p_case: target }))
    const eligible = await candidates()
    assert.ok(eligible.length >= 1)
    const profile = eligible[0].agent_id
    db(
      `update public.agent_profiles set available_until=clock_timestamp() where membership_id='${profile}';`,
    )
    try {
      assert.ok(!(await candidates()).some((row) => row.agent_id === profile))
    } finally {
      db(
        `update public.agent_profiles set available_until=clock_timestamp()+interval '30 days' where membership_id='${profile}';`,
      )
    }
    const beforeAssignment = await candidates(probe)
    const managerCase = url + "/l1/cases/" + high
    await manager.page.goto(managerCase)
    await manager.page
      .getByRole("button", { name: "Assign recommended agent" })
      .click()
    await manager.page.getByText(/Assignment · assigned/).waitFor()
    const assignment = await result(
      client
        .from("assignments")
        .select("id,agent_id,effort")
        .eq("case_id", high)
        .is("ended_at", null)
        .single(),
    )
    activeAssignment = assignment.id
    const beforeWorkload = beforeAssignment.find(
      (row) => row.agent_id === assignment.agent_id,
    )
    const afterWorkload = (await candidates(probe)).find(
      (row) => row.agent_id === assignment.agent_id,
    )
    assert.ok(beforeWorkload)
    if (afterWorkload)
      assert.equal(
        afterWorkload.workload,
        beforeWorkload.workload + assignment.effort,
      )
    else
      assert.equal(
        beforeWorkload.workload + assignment.effort,
        beforeWorkload.capacity,
      )

    agent = await signIn(
      browser,
      url,
      "agent",
      assignment.agent_id === id("cedar/member/agent") ? "agent" : "agent2",
      fixture,
    )
    await agent.page.goto(url + "/agent/cases/" + high + "/notes")
    await agent.page
      .getByRole("button", { name: "Prepare field capture" })
      .click()
    await agent.page.getByLabel("Original words or activity notes").waitFor()
    await agent.page.getByRole("link", { name: "Field sync" }).click()
    await agent.page.evaluate(() => navigator.serviceWorker.ready)
    await agent.page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await agent.context.setOffline(true)
    await agent.page.reload()
    await agent.page.getByLabel("Saved case").selectOption(high)
    if (fixture.origin) {
      await agent.page
        .getByLabel("Original words or activity notes")
        .fill("Synthetic offline sync " + token)
      await agent.page.getByRole("button", { name: "Save field draft" }).click()
      await agent.page.getByText(/note .* Pending sync/).waitFor()
      await agent.context.setOffline(false)
      await agent.page.getByText(/note .* Accepted by server/).waitFor()
      await agent.context.setOffline(true)
      await agent.page.reload()
      await agent.page.getByLabel("Saved case").selectOption(high)
    }
    await agent.page
      .getByLabel("Original words or activity notes")
      .fill("Synthetic draft after revocation " + token)
    await agent.page.getByRole("button", { name: "Save field draft" }).click()
    await agent.page.getByText(/note .* Pending sync/).waitFor()
    db(
      `update public.assignments set ended_at=clock_timestamp() where id='${assignment.id}';`,
    )
    activeAssignment = undefined
    await agent.context.setOffline(false)
    await agent.page.getByText("No retained drafts.").waitFor()
    await agent.page
      .getByText("Open an assigned case online to prepare field capture.")
      .waitFor()
    assert.equal(
      db(`select count(*) from public.activities where case_id='${high}';`),
      fixture.origin ? "1" : "0",
    )

    await manager.page.getByLabel("Template revision").fill("demo-v2")
    await manager.page
      .getByRole("button", { name: "Evaluate repayment reminder" })
      .click()
    await manager.page
      .getByText(/template or purpose denied/i)
      .first()
      .waitFor()

    await portal.page.goto(url + "/borrower/cases/" + high + "/pay")
    const pay = async (minor, remaining) => {
      await portal.page
        .getByLabel("Payment amount in paise")
        .fill(String(minor))
      await portal.page
        .getByRole("button", { name: "Create simulation intent" })
        .click()
      const item = portal.page
        .locator("li")
        .filter({ hasText: "Simulator intent" })
        .locator("code")
        .first()
      const pending = await item.textContent()
      assert.match(pending, /^[a-f0-9-]{36}$/)
      assert.equal((await fixture.settle(pending)).outcome, "capture_posted")
      if (fixture.origin)
        assert.equal((await fixture.settle(pending)).outcome, "replay")
      await portal.page
        .getByText("Remaining " + remaining + " INR", { exact: false })
        .waitFor()
    }
    await pay(100000, 1813)
    await pay(181300, 0)
    await portal.page
      .getByRole("link", { name: /Payment receipt/ })
      .first()
      .click()
    await portal.page
      .getByRole("heading", { name: "Payment receipt" })
      .waitFor()
    if (fixture.origin)
      await portal.page.getByText("Verified hosted simulation").waitFor()
    const settled = await summary()
    assert.equal(
      BigInt(settled.collected_minor),
      BigInt(initial.collected_minor) + 281300n,
    )
    assert.equal(settled.paid_cases, initial.paid_cases + 1)
    const audit = await result(
      client.from("audit_events").select("action").eq("case_id", high),
    )
    assert.ok(audit.some((item) => item.action === "payment_event"))
    assert.ok(
      await result(client.rpc("verify_audit", { p_org: org })).then(
        (chain) => chain.valid,
      ),
    )

    await manager.page
      .getByRole("link", { name: "Strategies", exact: true })
      .click()
    await manager.page
      .getByLabel("Branch and portfolio")
      .selectOption({ label: "Branch 1 / Portfolio 1" })
    const run = async (response) => {
      await manager.page
        .getByLabel("Digital response assumption (%)")
        .fill(String(response))
      await manager.page
        .getByRole("button", { name: "Compare strategies" })
        .click()
      await manager.page.getByText("Strategy comparison saved.").waitFor()
      return (
        await result(
          client
            .from("strategy_runs")
            .select("id,assumptions,results")
            .eq("org_id", org)
            .order("created_at", { ascending: false })
            .limit(1),
        )
      )[0]
    }
    const pessimistic = await run(0)
    const optimistic = await run(100)
    assert.equal(pessimistic.assumptions.digital_success_pct, 0)
    assert.equal(optimistic.assumptions.digital_success_pct, 100)
    assert.notDeepEqual(optimistic.results, pessimistic.results)
    console.log(
      (fixture.origin ? "Cloud browser" : "Phase 9 browser") +
        " passed: CSV intake, ranking and assignment, offline authorization, policy denial, signed payments, receipt, reports, audit and changed Digital Twin assumptions.",
    )
  } finally {
    if (activeAssignment)
      db(`update public.assignments set ended_at=clock_timestamp()
        where id='${activeAssignment}' and ended_at is null;`)
    for (const session of [manager, portal, agent])
      await session?.context.close()
    if (fixture.origin) await client.auth.signOut({ scope: "local" })
  }
}
