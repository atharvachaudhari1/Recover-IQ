import { draftRow, openWorkspaceLink } from "./browser-ui.mjs"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { db, id } from "./local-demo.mjs"

const pass = () => readFileSync(".env.demo.local", "utf8").trim()
async function signIn(browser, url, role, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...options,
  })
  const page = await context.newPage()
  await page.goto(url + "/sign-in")
  await page
    .getByLabel("Email", { exact: true })
    .fill("cedar." + role + "@example.test")
  await page.getByLabel("Password", { exact: true }).fill(pass())
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await page.waitForURL(url + "/" + role)
  return { context, page }
}

export async function checkPhase6Browser(browser, url) {
  const target =
    db(`select c.id from cases c join loan_accounts a on a.id=c.account_id
      where a.org_id='${id("cedar")}' and a.account_ref='A001'`)
  assert.match(target, /^[a-f0-9-]{36}$/)
  const tag = randomUUID().slice(0, 8)
  const words = "कृत्रिम नोंद " + tag
  const marker = "Synthetic service review " + tag
  let agent, l2, borrower
  try {
    agent = await signIn(browser, url, "agent", {
      geolocation: { latitude: 19.1111, longitude: 72.8999, accuracy: 31 },
      permissions: ["geolocation"],
    })
    const { context, page } = agent
    await page.goto(url + "/agent/cases/" + target + "/visit")
    await page.getByRole("button", { name: "Prepare field capture" }).click()
    await page.getByLabel("Activity type").selectOption("visit")
    await page
      .getByLabel("Permission recorded to capture coarse device location")
      .check()
    await page.getByRole("button", { name: "Capture coarse location" }).click()
    await page.getByText(/reported accuracy 31 m/).waitFor()
    await page
      .getByLabel("Original words or activity notes")
      .fill("Synthetic location check " + tag)
    await page.getByRole("button", { name: "Save field draft" }).click()
    await page
      .getByText("Draft saved. Open Field sync to check its status.")
      .waitFor()
    await openWorkspaceLink(page, "Field sync")
    await page.getByRole("heading", { name: "Field sync" }).waitFor()
    await draftRow(page, "visit", "Accepted by server").waitFor()
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await context.setOffline(true)
    await page.reload()
    await page.getByLabel("Saved case").selectOption(target)
    await page.getByLabel("Original language").selectOption("mr")
    await page.getByLabel("Original words or activity notes").fill(words)
    await page.getByRole("button", { name: "Save field draft" }).click()
    await draftRow(page, "note", "Pending sync").waitFor()
    const privatePackets = await page.evaluate(async (plaintext) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("recover-iq-field")
        request.onsuccess = () => resolve(request.result)
        request.onerror = reject
      })
      try {
        const rows = await new Promise((resolve, reject) => {
          const request = db
            .transaction("packets")
            .objectStore("packets")
            .getAll()
          request.onsuccess = () => resolve(request.result)
          request.onerror = reject
        })
        return (
          rows.length > 1 &&
          rows.every(
            (row) =>
              row.ciphertext instanceof ArrayBuffer &&
              !new TextDecoder().decode(row.ciphertext).includes(plaintext) &&
              !JSON.stringify(row).includes(plaintext),
          )
        )
      } finally {
        db.close()
      }
    }, words)
    assert.equal(privatePackets, true)
    await context.setOffline(false)
    await draftRow(page, "note", "Accepted by server").waitFor()
    l2 = await signIn(browser, url, "l2")
    await l2.page.goto(url + "/l2/cases/" + target)
    const fieldActivity = l2.page.getByRole("heading", {
      name: "Field activity",
      exact: true,
    })
    await l2.page
      .locator('[data-slot="card"]')
      .filter({ has: fieldActivity })
      .getByText(words, { exact: true })
      .waitFor()
    await l2.page
      .locator("li")
      .filter({ hasText: "Synthetic location check " + tag })
      .getByText(/Device-reported coarse location 19.11, 72.9/)
      .waitFor()
    const visit = l2.page
      .locator("li")
      .filter({ hasText: "Synthetic location check " + tag })
    await l2.page
      .getByRole("region", { name: "Coarse case visit locations" })
      .waitFor()
    await visit.getByRole("button", { name: "Confirm visit evidence" }).click()
    await visit.getByText("Manager-confirmed evidence").waitFor()

    borrower = await signIn(browser, url, "borrower")
    const base = url + "/borrower/cases/" + target
    await borrower.page.goto(base + "/promises")
    await borrower.page.getByLabel("Promised amount (INR ₹)").fill("60.00")
    await borrower.page
      .getByLabel("Promised payment date")
      .fill(new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10))
    await borrower.page
      .getByRole("button", { name: "Record repayment promise" })
      .click()
    await borrower.page.getByText("Repayment promise recorded.").waitFor()
    await borrower.page.goto(base + "/disputes")
    await borrower.page.getByLabel("Dispute category").selectOption("servicing")
    await borrower.page.getByLabel("Describe the issue").fill(marker)
    await borrower.page.getByRole("button", { name: "Submit dispute" }).click()
    await borrower.page.getByText("Dispute submitted for review.").waitFor()
    await openWorkspaceLink(l2.page, "Review queue")
    await l2.page
      .locator("li")
      .filter({ hasText: marker })
      .getByRole("button", { name: "Resolve dispute" })
      .click()
    await l2.page.getByText("Dispute resolved.", { exact: true }).waitFor()
    await borrower.page.reload()
    await borrower.page
      .locator("li")
      .filter({ hasText: marker })
      .getByText("servicing · resolved", { exact: true })
      .waitFor()
    assert.equal(
      await borrower.page.getByText(words, { exact: true }).count(),
      0,
    )
    assert.ok(
      await borrower.page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    console.log(
      "Phase 6 browser passed: consented coarse GPS, encrypted offline notes, replay, borrower requests and manager resolution.",
    )
  } finally {
    for (const session of [agent, l2, borrower]) await session?.context.close()
  }
}
