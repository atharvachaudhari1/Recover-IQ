import { openWorkspaceLink, remainingEquals } from "./browser-ui.mjs"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { envelope, login, record, runtime } from "./local-demo.mjs"
import { sandboxBody, signedSandboxEvent } from "./payment-sandbox.mjs"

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
    .getByLabel("Password", { exact: true })
    .fill(readFileSync(".env.demo.local", "utf8").trim())
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL(url + "/" + role)
  return { context, page }
}
export async function checkPhase7Browser(browser, url) {
  const managerClient = await login(runtime(), "cedar", "l1")
  const ref = randomUUID().replaceAll("-", "")
  const { data: batch, error } = await managerClient.rpc(
    "import_cases",
    envelope("cedar", ref, [record(ref, "P001", "75")]),
  )
  assert.ifError(error)
  const { data: recorded, error: readError } = await managerClient
    .from("intake_rows")
    .select("case_id")
    .eq("batch_id", batch)
    .single()
  assert.ifError(readError)
  const target = recorded.case_id
  let borrower, executive, manager
  try {
    borrower = await signIn(browser, url, "borrower")
    executive = await signIn(browser, url, "executive")
    manager = await signIn(browser, url, "l2")
    const payPath = "/borrower/cases/" + target + "/pay"
    await borrower.page.goto(url + payPath)
    await executive.page.goto(url + "/executive/cases/" + target)
    await manager.page.goto(url + "/l2/cases/" + target)
    await borrower.page.getByLabel("Payment amount (INR ₹)").fill("500.00")
    await borrower.page
      .getByRole("button", { name: "Create simulation intent" })
      .click()
    await borrower.page.getByText("Simulation intent created.").waitFor()
    const first = await borrower.page
      .locator("li")
      .filter({ hasText: "Simulator intent" })
      .locator("code")
      .first()
      .textContent()
    assert.match(first, /^[a-f0-9-]{36}$/)
    assert.equal(
      signedSandboxEvent(JSON.stringify(sandboxBody(first))).outcome,
      "capture_posted",
    )
    await remainingEquals(borrower.page, 750).waitFor()
    await remainingEquals(manager.page, 750).waitFor()
    await remainingEquals(executive.page, 750).waitFor()
    await borrower.page.getByRole("link", { name: /Payment receipt/ }).click()
    await borrower.page
      .getByRole("heading", { name: "Payment receipt", exact: true })
      .waitFor()
    await borrower.page
      .getByText("Verified local simulation", { exact: true })
      .waitFor()
    await borrower.page.goto(url + payPath)
    await borrower.page.getByLabel("Payment amount (INR ₹)").fill("750.00")
    await borrower.page
      .getByRole("button", { name: "Create simulation intent" })
      .click()
    const newest = await borrower.page
      .locator("li")
      .filter({ hasText: "Simulator intent" })
      .locator("code")
      .first()
      .textContent()
    assert.match(newest, /^[a-f0-9-]{36}$/)
    assert.equal(
      signedSandboxEvent(JSON.stringify(sandboxBody(newest))).outcome,
      "capture_posted",
    )
    await executive.page.getByText(/Paid · 75 DPD at last intake/i).waitFor()
    await remainingEquals(borrower.page, 0).waitFor()
    await manager.page.getByLabel("Cost amount (INR ₹)").fill("99.00")
    await manager.page
      .getByRole("button", { name: "Record simulation cost" })
      .click()
    await manager.page.getByText("Cost recorded in simulation.").waitFor()
    await openWorkspaceLink(executive.page, "Reports")
    await executive.page
      .getByRole("heading", { name: "Collection and cost" })
      .waitFor()
    await executive.page
      .getByRole("heading", { name: "Accepted field activity" })
      .waitFor()
    assert.ok(
      await executive.page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    console.log(
      "Phase 7 browser passed: partial and complete simulated posting, independent case refresh, receipt, cost capture and scoped reports.",
    )
  } finally {
    for (const session of [borrower, executive, manager])
      await session?.context.close()
  }
}
