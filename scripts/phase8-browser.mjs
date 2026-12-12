import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { db, envelope, id, login, record, runtime } from "./local-demo.mjs"

async function signIn(browser, url, role) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await page.goto(url + "/sign-in")
  await page
    .getByLabel("Email", { exact: true })
    .fill("cedar." + role + "@example.test")
  await page
    .getByLabel("Password")
    .fill(readFileSync(".env.demo.local", "utf8").trim())
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL(url + "/" + role)
  return { context, page }
}
export async function checkPhase8Browser(browser, url) {
  const client = await login(runtime(), "cedar", "l1")
  const token = randomUUID().replaceAll("-", "")
  const { data: batch, error } = await client.rpc(
    "import_cases",
    envelope("cedar", token, [record(token, "P001", "90")]),
  )
  assert.ifError(error)
  const caseResult = await client
    .from("intake_rows")
    .select("case_id")
    .eq("batch_id", batch)
    .single()
  assert.ifError(caseResult.error)
  const target = caseResult.data.case_id
  const marker = "Synthetic support " + token
  let manager, l2, borrower, agent
  try {
    manager = await signIn(browser, url, "l1")
    l2 = await signIn(browser, url, "l2")
    borrower = await signIn(browser, url, "borrower")
    await manager.page
      .getByRole("link", { name: "Strategies", exact: true })
      .click()
    await manager.page
      .getByRole("heading", { name: "Recovery Digital Twin" })
      .waitFor()
    await manager.page
      .getByLabel("Branch and portfolio")
      .selectOption({ label: "Branch 1 / Portfolio 1" })
    await manager.page
      .getByRole("button", { name: "Compare strategies" })
      .click()
    await manager.page.getByText("Strategy comparison saved.").waitFor()
    await manager.page
      .getByRole("heading", { name: "digital first", exact: true })
      .waitFor()
    await manager.page
      .getByRole("button", { name: "Replay frozen simulation" })
      .click()
    await manager.page.getByText("Frozen simulation reproduced.").waitFor()
    await manager.page
      .getByRole("link", { name: "Policy learning", exact: true })
      .click()
    await manager.page
      .getByLabel("Branch and portfolio")
      .selectOption({ label: "Branch 1 / Portfolio 1" })
    await manager.page
      .getByRole("button", { name: "Load current policy" })
      .click()
    await manager.page
      .getByRole("button", { name: "Compare candidate" })
      .click()
    await manager.page
      .getByRole("heading", { name: "Retrospective comparison" })
      .waitFor()

    const support = url + "/borrower/cases/" + target + "/support"
    await borrower.page.goto(support)
    await borrower.page.getByLabel("Describe your circumstances").fill(marker)
    await borrower.page
      .getByRole("button", { name: "Request support", exact: true })
      .click()
    await borrower.page
      .getByText("Support request sent for human review.")
      .waitFor()
    await l2.page
      .getByRole("link", { name: "Support reviews", exact: true })
      .click()
    await l2.page
      .locator("li")
      .filter({ hasText: marker })
      .getByRole("button", { name: "Approve support" })
      .click()
    await l2.page.getByText("Support · approved", { exact: true }).waitFor()
    await borrower.page.getByText(/request date discussion/).waitFor()
    await l2.page
      .getByRole("link", { name: "Regional mood", exact: true })
      .click()
    await l2.page
      .getByRole("heading", { name: "Regional repayment mood", exact: true })
      .waitFor()
    await borrower.page.goto(url + "/l1/strategies")
    await borrower.page
      .getByRole("alert")
      .filter({ hasText: "Page unavailable" })
      .waitFor()
    if (process.env.RECOVER_IQ_VOICE_FIXTURES) {
      agent = await signIn(browser, url, "agent")
      const existing =
        db(`select c.id from cases c join loan_accounts a on a.id=c.account_id
        where a.org_id='${id("cedar")}' and a.account_ref='A001'`)
      await agent.page.goto(url + "/agent/cases/" + existing + "/notes")
      await agent.page
        .getByRole("button", { name: "Prepare field capture" })
        .click()
      await agent.page.getByLabel("Original language").selectOption("hi")
      await agent.page
        .getByText("Draft from local audio", { exact: true })
        .click()
      await agent.page
        .getByLabel("Audio file")
        .setInputFiles(join(process.env.RECOVER_IQ_VOICE_FIXTURES, "hi.wav"))
      await agent.page
        .getByRole("button", { name: "Transcribe locally" })
        .click()
      await agent.page
        .getByLabel("Review transcription")
        .waitFor({ timeout: 120000 })
      await agent.page
        .getByRole("button", { name: "Use reviewed draft" })
        .click()
      const words = await agent.page
        .getByLabel("Original words or activity notes")
        .inputValue()
      assert.match(words, /[\u0900-\u097f]/)
      console.log(
        "Phase 8 browser used the real local audio worker and reviewed a Hindi draft.",
      )
    }
    console.log(
      "Phase 8 browser passed: frozen strategy comparison, learning preview, borrower support, independent review and regional scope.",
    )
  } finally {
    for (const context of [manager, l2, borrower, agent])
      await context?.context.close()
  }
}
