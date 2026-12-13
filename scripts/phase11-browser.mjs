import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright-core"
import { preview } from "vite"
import { db, id, login, runtime } from "./local-demo.mjs"

const output = process.env.RIQ_UI_EVIDENCE
const axe = process.env.RIQ_AXE_SCRIPT
const widths = [320, 390, 768, 1024, 1440]
const port = 47635
const base = "http://127.0.0.1:" + port
const password = readFileSync(".env.demo.local", "utf8").trim()
const caseId =
  db(`select c.id from cases c join loan_accounts a on a.id=c.account_id
  where a.org_id='${id("cedar")}' and a.account_ref='A001';`)
const foreignCaseId =
  db(`select c.id from cases c join loan_accounts a on a.id=c.account_id
  where a.org_id='${id("lotus")}' and a.account_ref='A001';`)
assert.match(caseId, /^[a-f0-9-]{36}$/)
assert.match(foreignCaseId, /^[a-f0-9-]{36}$/)
const portal = await login(runtime(), "cedar", "borrower")
const receipts = await portal
  .from("receipts")
  .select("id,amount_minor")
  .gt("amount_minor", 0)
  .order("issued_at", { ascending: false })
  .limit(1)
assert.ifError(receipts.error)
assert.ok(
  receipts.data.length,
  "Run the local payment browser workflow to create a verified receipt first.",
)

const server = await preview({
  preview: { host: "127.0.0.1", port, strictPort: true },
})
const browser = await chromium.launch({ channel: "chrome", headless: true })
const findings = []
const measured = []
if (output) mkdirSync(output, { recursive: true })

function note(route, width, kind, details) {
  findings.push({ route, width, kind, details })
}

async function settled(page) {
  await page.getByRole("main").waitFor()
  await page.waitForFunction(
    () => !document.querySelector('[role="status"][aria-label="Loading"]'),
  )
  await page.evaluate(() => document.fonts.ready)
}

async function inspect(page, route, name, heading, setup) {
  const errors = new Set()
  const onError = (error) => errors.add(error.message)
  const onConsole = (message) => {
    if (message.type() === "error") errors.add(message.text())
  }
  page.on("pageerror", onError)
  page.on("console", onConsole)
  try {
    await page.goto(base + route)
    await page.getByRole("heading", { name: heading }).first().waitFor()
    if (setup) await setup(page)
    await settled(page)
    if (axe) await page.addScriptTag({ path: axe })
    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 960 })
      await page.mouse.move(0, 0)
      const scrollWidth = await page.evaluate(async () => {
        await new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        )
        return document.documentElement.scrollWidth
      })
      if (scrollWidth > width)
        note(route, width, "horizontal overflow", scrollWidth)
      if (width !== 390 && width !== 1440) continue
      if (name === "compliance-firewall") {
        await page
          .getByRole("heading", { name: "Compliance Firewall", exact: true })
          .scrollIntoViewIfNeeded()
      }
      if (axe) {
        const violations = await page.evaluate(async () => {
          const report = await window.axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          })
          return report.violations.map(({ id, nodes }) => ({
            id,
            nodes: nodes.map((node) => ({
              target: node.target,
              summary: node.failureSummary,
            })),
          }))
        })
        if (violations.length) note(route, width, "accessibility", violations)
      }
      if (output)
        await page.screenshot({
          path: join(output, `${name}-${width}.png`),
          animations: "disabled",
        })
    }
    const modeErrors = await page
      .getByText("Unable to load data", { exact: true })
      .count()
    if (modeErrors) note(route, null, "request error state", modeErrors)
    measured.push(name)
  } catch (error) {
    note(route, null, "route check", error.message)
  } finally {
    page.off("pageerror", onError)
    page.off("console", onConsole)
    for (const message of errors) note(route, null, "console error", message)
  }
}

const pages = {
  executive: [
    ["", "executive", /executive/i],
    ["/portfolios", "portfolio-comparison", /portfolios & branch/i],
  ],
  l1: [
    ["", "l1", /l1 portfolio command center/i],
    ["/intake", "intake", /case intake/i],
    ["/strategies", "digital-twin", /recovery digital twin/i],
    [
      "/policies",
      "policies",
      /synthetic policies/i,
      (page) =>
        page.getByText("Propose revision", { exact: true }).first().click(),
    ],
    ["/learning", "learning", /policy learning/i],
    ["/audit", "audit", /audit trail/i],
  ],
  l2: [
    ["", "l2", /l2 branch operations overview/i],
    ["/assignments", "assignments", /assignment/i],
    ["/field", "field-verification", /verification/i],
  ],
  agent: [
    ["", "agent", /assigned worklist/i],
    ["/sync", "field-sync", /field sync/i],
    ["/progress", "field-progress", /field progress/i],
  ],
  borrower: [["", "borrower", /loan accounts/i]],
}

async function checkRole(role, routes) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  context.setDefaultTimeout(12_000)
  const page = await context.newPage()
  try {
    await page.goto(base + "/sign-in")
    await page
      .getByLabel("Email", { exact: true })
      .fill(`cedar.${role}@example.test`)
    await page.getByLabel("Password", { exact: true }).fill(password)
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await page.waitForURL(base + "/" + role)
    const casePath = "/cases/" + caseId
    const tests = [
      ...routes,
      ["/cases", role + "-cases", /cases|assigned worklist|loan accounts/i],
      [casePath, role + "-case", /case details/i],
    ]
    if (["executive", "l1", "l2"].includes(role)) {
      tests.push(
        ["/reports", role + "-reports", /recovery operations/i],
        ["/sentiment", role + "-sentiment", /regional repayment mood/i],
      )
    }
    if (["l1", "l2"].includes(role)) {
      tests.push(
        ["/reviews", role + "-reviews", /review queue/i],
        ["/support", role + "-support-reviews", /support reviews/i],
      )
    }
    if (role !== "executive") {
      tests.push(
        [casePath + "/pay", role + "-payment", /payments and receipts/i],
        [casePath + "/promises", role + "-promise", /repayment promises/i],
        [casePath + "/disputes", role + "-dispute", /dispute/i],
        [casePath + "/support", role + "-case-support", /repayment support/i],
        [
          "/receipts/" + receipts.data[0].id,
          role + "-receipt",
          role === "borrower"
            ? /payment receipt/i
            : /payment receipt|receipt unavailable/i,
        ],
      )
    }
    if (role === "agent") {
      tests.push(
        [casePath + "/visit", "visit-capture", /capture field evidence/i],
        [casePath + "/notes", "note-capture", /capture field evidence/i],
      )
    }
    if (role === "l2") {
      tests.push([
        casePath,
        "compliance-firewall",
        /case details/i,
        async (detail) => {
          await detail.getByRole("tab", { name: "Risk & history" }).focus()
          await detail.keyboard.press("ArrowRight")
          const operations = detail.getByRole("tab", {
            name: "Allocation & firewall",
          })
          await operations
            .and(detail.locator('[aria-selected="true"]'))
            .waitFor()
          await detail
            .getByRole("heading", { name: "Compliance Firewall" })
            .waitFor()
        },
      ])
    }
    if (role === "l1") {
      tests.push([
        "/strategies",
        "digital-twin-results",
        /recovery digital twin/i,
        async (twin) => {
          await twin
            .getByLabel("Branch and portfolio")
            .selectOption({ label: "Branch 1 / Portfolio 1" })
          await twin.getByRole("button", { name: "Compare strategies" }).click()
          await twin
            .getByText("Strategy comparison saved.", { exact: true })
            .waitFor()
          await twin
            .getByRole("heading", {
              name: "Modeled Recovery vs Operational Cost (INR)",
            })
            .scrollIntoViewIfNeeded()
        },
      ])
    }
    for (const [path, name, heading, setup] of tests)
      await inspect(page, "/" + role + path, name, heading, setup)

    if (role === "l1") {
      await page.setViewportSize({ width: 390, height: 844 })
      const route = "**/rest/v1/ranked_cases?*"
      let release
      const delayed = new Promise((resolve) => {
        release = resolve
      })
      await page.route(route, async (request) => {
        await delayed
        await request.fulfill({
          status: 503,
          json: { message: "Synthetic request failure" },
        })
      })
      await page.goto(base + "/l1/cases")
      await page.getByRole("status", { name: "Loading" }).waitFor()
      release()
      await page
        .getByRole("alert")
        .filter({ hasText: "Synthetic request failure" })
        .waitFor()
      await page.unroute(route)
      await page.getByRole("button", { name: "Retry", exact: true }).click()
      const search = page.getByRole("searchbox", { name: "Search cases" })
      await search.pressSequentially("no matching synthetic case")
      assert.equal(await search.inputValue(), "no matching synthetic case")
      await page.getByText(/No matching cases/).waitFor()
      await search.fill("")
      await page.locator("a[data-case-id]:visible").first().waitFor()

      const trigger = page.getByRole("button", { name: "Open navigation menu" })
      await trigger.focus()
      await page.keyboard.press("Enter")
      const drawer = page.getByRole("dialog", { name: "Workspace Navigation" })
      await drawer.waitFor()
      if (output)
        await page.screenshot({
          path: join(output, "mobile-navigation-390.png"),
          animations: "disabled",
        })
      await page.keyboard.press("Escape")
      await drawer.waitFor({ state: "hidden" })
      assert.equal(
        await trigger.evaluate((el) => document.activeElement === el),
        true,
      )

      await page.goto(base + "/l1/cases/" + foreignCaseId)
      await page
        .getByRole("heading", { name: "Case unavailable", exact: true })
        .waitFor()
      assert.equal(
        await page
          .getByRole("heading", { name: "Case history", exact: true })
          .count(),
        0,
      )
    }

    if (role === "agent") {
      await page.goto(base + "/agent" + casePath + "/visit")
      await page.getByRole("button", { name: "Prepare field capture" }).click()
      await page.getByLabel("Original words or activity notes").waitFor()
      await page.evaluate(() => navigator.serviceWorker.ready)
      await page.waitForFunction(() => navigator.serviceWorker.controller)
      await context.setOffline(true)
      await inspect(
        page,
        "/agent/sync",
        "offline-field-capture",
        /field sync/i,
        async (offline) => {
          await offline.getByLabel("Saved case").selectOption(caseId)
          await offline.getByLabel("Original words or activity notes").waitFor()
        },
      )
      await context.setOffline(false)
    }

    if (role === "borrower" && output) {
      await page.goto(base + "/borrower/receipts/" + receipts.data[0].id)
      await page
        .getByRole("heading", { name: "Payment receipt", exact: true })
        .waitFor()
      await page.emulateMedia({ media: "print" })
      assert.equal(
        await page.getByRole("button", { name: "Print receipt" }).isVisible(),
        false,
      )
      await page.pdf({
        path: join(output, "receipt-print.pdf"),
        format: "A4",
        printBackground: true,
      })
    }
  } finally {
    await context.close()
  }
}

try {
  const publicPage = await browser.newPage()
  await inspect(publicPage, "/", "public-home", /recover-iq/i)
  await inspect(publicPage, "/sign-in", "sign-in", /sign in/i)
  await publicPage.close()
  const roles = await Promise.allSettled(
    Object.entries(pages).map(([role, routes]) => checkRole(role, routes)),
  )
  roles.forEach((result, index) => {
    if (result.status === "rejected")
      note(Object.keys(pages)[index], null, "role setup", result.reason.message)
  })
  const report = {
    routesChecked: measured.sort(),
    widths,
    axe: Boolean(axe),
    findings,
  }
  if (output)
    writeFileSync(
      join(output, "route-results.json"),
      JSON.stringify(report, null, 2),
    )
  console.log(
    `Checked ${measured.length} route views at ${widths.join(", ")} px with ${findings.length} findings.`,
  )
  for (const item of findings)
    console.log(
      item.route,
      item.width ?? "",
      item.kind,
      JSON.stringify(item.details),
    )
  assert.deepEqual(
    findings.map(({ route, width, kind }) => ({ route, width, kind })),
    [],
  )
} finally {
  await browser.close()
  await server.close()
}
