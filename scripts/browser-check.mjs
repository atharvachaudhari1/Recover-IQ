import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { chromium } from "playwright-core"
import { preview } from "vite"
import { checkPhase5Browser } from "./phase5-browser.mjs"
import { checkPhase6Browser } from "./phase6-browser.mjs"
import { checkPhase7Browser } from "./phase7-browser.mjs"
import { checkPhase8Browser } from "./phase8-browser.mjs"
import { checkPhase9Browser } from "./phase9-browser.mjs"

const port = process.env.RIQ_LOCAL_SCRATCH === "1" ? 47625 : 47624
const server = await preview({
  preview: { host: "127.0.0.1", port, strictPort: true },
})
const url = "http://127.0.0.1:" + port
let browser
try {
  browser = await chromium.launch({ channel: "chrome", headless: true })
  for (const role of ["l1", "l2", "executive", "agent", "borrower"]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    })
    try {
      const page = await context.newPage()
      const errors = []
      page.on("pageerror", (e) => errors.push(e.message))
      await page.goto(url)
      await page.getByRole("heading", { name: "Recover-IQ" }).waitFor()
      await page.evaluate(() => navigator.serviceWorker.ready)
      await page.waitForFunction(() => !!navigator.serviceWorker.controller)
      await context.setOffline(true)
      const offline = await page.reload()
      assert.ok(offline.fromServiceWorker())
      await page.getByRole("heading", { name: "Recover-IQ" }).waitFor()
      await context.setOffline(false)
      await page.goto(url + "/" + role)
      await page.waitForURL("**/sign-in")
      await page
        .getByLabel("Email", { exact: true })
        .fill("cedar." + role + "@example.test")
      await page
        .getByLabel("Password")
        .fill(readFileSync(".env.demo.local", "utf8").trim())
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
      await page.waitForURL(url + "/" + role)
      await page.getByRole("heading", { name: "Cases", exact: true }).waitFor()
      await page.reload()
      await page.getByRole("link", { name: "Cases", exact: true }).click()
      await page.waitForURL(url + "/" + role + "/cases")
      await page
        .getByRole("link", { name: /^Case [0-9a-f]/ })
        .first()
        .click()
      await page.getByRole("heading", { name: "Case history" }).waitFor()
      await page.locator("li").first().waitFor()
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      if (role === "l1") {
        await page.getByRole("link", { name: "Case intake" }).click()
        await page
          .getByRole("heading", { name: "Case intake", exact: true })
          .waitFor()
        await page
          .getByLabel("Branch and portfolio")
          .selectOption({ label: "Branch 1 / Portfolio 1" })
        await page
          .getByLabel("CSV file")
          .setInputFiles("scripts/demo-intake.csv")
        await page.getByRole("heading", { name: /Preview/ }).waitFor()
        await page.getByRole("button", { name: "Import records" }).click()
        await page.getByText("Row 4 · invalid_fields").waitFor()
      } else {
        await page.goto(url + "/l1/intake")
        await page
          .getByRole("alert")
          .filter({ hasText: "Page unavailable" })
          .waitFor()
      }
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll("main *")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
          .map((el) => [
            el.tagName,
            el.className,
            Math.round(el.getBoundingClientRect().right),
          ]),
      )
      assert.deepEqual(overflow, [])
      await page.getByRole("button", { name: "Sign out" }).click()
      await page.waitForURL("**/sign-in")
      assert.deepEqual(errors, [])
      console.log(
        role +
          ": sign-in, role route, restore, detail/history, scope, sign-out and mobile layout passed.",
      )
    } finally {
      await context.close()
    }
  }
  console.log(
    "16 landing, production preview, app-shell offline reload and role browser flows passed.",
  )
  const all = process.argv.includes("--all")
  if (all || process.argv.includes("--phase5"))
    await checkPhase5Browser(browser, url)
  if (all || process.argv.includes("--phase6"))
    await checkPhase6Browser(browser, url)
  if (all || process.argv.includes("--phase7"))
    await checkPhase7Browser(browser, url)
  if (all || process.argv.includes("--phase8"))
    await checkPhase8Browser(browser, url)
  if (all || process.argv.includes("--phase9"))
    await checkPhase9Browser(browser, url)
} finally {
  await browser?.close()
  await server.close()
}
