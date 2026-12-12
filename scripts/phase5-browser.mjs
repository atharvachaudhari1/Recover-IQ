import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { randomUUID } from "node:crypto"
import { db, envelope, id, login, record, runtime } from "./local-demo.mjs"

async function signIn(browser, url, role, expectedRole = role) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(url + "/sign-in")
  await page
    .getByLabel("Email", { exact: true })
    .fill("cedar." + role + "@example.test")
  await page
    .getByLabel("Password")
    .fill(readFileSync(".env.demo.local", "utf8").trim())
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL(url + "/" + expectedRole)
  return { page, context, errors }
}
const h = (page, name) =>
  page.getByRole("heading", { name, exact: true }).waitFor()
export async function checkPhase5Browser(browser, url) {
  const client = await login(runtime(), "cedar", "l1")
  const key = randomUUID().replaceAll("-", "")
  const { data: batch, error } = await client.rpc(
    "import_cases",
    envelope("cedar", key, [record(key, key, "96")]),
  )
  assert.ifError(error)
  const { data: item, error: rowError } = await client
    .from("intake_rows")
    .select("case_id")
    .eq("batch_id", batch)
    .single()
  assert.ifError(rowError)
  const target = item.case_id
  assert.match(target, /^[a-f0-9-]{36}$/)
  const org = id("cedar")
  db(`insert into case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
    values('${org}','${target}',4,200000,'400001','en',array['field']);
    insert into contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
    select org_id,borrower_id,'sms','repayment_reminder',true,now()+interval '1 day'
    from loan_accounts where id=(select account_id from cases where id='${target}');`)
  try {
    const manager = await signIn(browser, url, "l1")
    const peer = await signIn(browser, url, "l1peer", "l1")
    const borrower = await signIn(browser, url, "borrower")
    const { page } = manager
    await h(page, "Cases")
    await page
      .getByRole("link", { name: "Case " + target, exact: true })
      .click()
    await h(page, "Risk assessment")
    await page
      .getByText("Rule-based recovery priority", { exact: true })
      .waitFor()
    await page
      .getByText(/threshold met/)
      .first()
      .waitFor()
    await h(page, "Agent allocation")
    await page.getByRole("button", { name: "Assign recommended agent" }).click()
    await page
      .getByRole("status")
      .filter({ hasText: "Assignment · assigned" })
      .waitFor()
    await page.getByLabel("Template revision").fill("demo-v1")
    await page
      .getByRole("button", { name: "Evaluate repayment reminder" })
      .click()
    await page
      .getByRole("status")
      .filter({ hasText: "ALLOW · capacity reserved" })
      .waitFor()
    const action = db(
      `select j.id from outbox_jobs j join recovery_actions a on a.id=j.action_id where a.case_id='${target}'`,
    )
    assert.match(action, /^[a-f0-9-]{36}$/)
    assert.equal(
      db(`select riq_private.simulate_dispatch('${action}');`),
      "simulated",
    )
    await page.reload()
    await page.getByText(/simulated only/).waitFor()
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )

    await page.getByRole("link", { name: "Policies", exact: true }).click()
    await h(page, "Synthetic policies")
    const pair = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", {
          name: "Branch 1 / Portfolio 1",
          exact: true,
        }),
      })
    await pair.getByText("Propose revision", { exact: true }).click()
    const expires = new Date(Date.now() + 9 * 86400000)
    expires.setMinutes(expires.getMinutes() - expires.getTimezoneOffset())
    await pair
      .getByLabel("Expires (local time)")
      .fill(expires.toISOString().slice(0, 16))
    await pair.getByRole("button", { name: "Submit policy proposal" }).click()
    await page
      .getByRole("status")
      .filter({ hasText: "Policy proposed for independent approval" })
      .waitFor()
    const version = db(
      `select id from policy_versions where org_id='${org}' and state='proposed' order by created_at desc limit 1`,
    )
    assert.match(version, /^[a-f0-9-]{36}$/)
    await peer.page.getByRole("link", { name: "Policies", exact: true }).click()
    await peer.page
      .locator("li")
      .filter({ hasText: version })
      .getByRole("button", { name: "Approve policy" })
      .click()
    await peer.page
      .getByRole("status")
      .filter({ hasText: "Policy · activated" })
      .waitFor()
    await page.getByRole("link", { name: "Audit", exact: true }).click()
    await h(page, "Audit trail")
    await page.getByRole("button", { name: "Verify audit chain" }).click()
    await page.getByRole("status").filter({ hasText: "Chain valid" }).waitFor()

    await borrower.page
      .getByRole("link", { name: /^Case [0-9a-f]/ })
      .first()
      .click()
    await h(borrower.page, "Case details")
    assert.equal(
      await borrower.page
        .getByRole("heading", { name: "Risk assessment" })
        .count(),
      0,
    )
    for (const session of [manager, peer, borrower]) {
      assert.deepEqual(session.errors, [])
      await session.context.close()
    }
    console.log(
      "32 browser risk, assignment, simulated outreach, separate L1 approval, audit and borrower privacy passed.",
    )
  } finally {
    db(
      `update assignments set ended_at=clock_timestamp() where case_id='${target}' and ended_at is null`,
    )
  }
}
