import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { caseLinks, openWorkspaceLink } from "./browser-ui.mjs"

export function vercelOrigin(value) {
  const url = new URL(value)
  if (
    url.protocol !== "https:" ||
    !/^[a-z0-9-]+\.vercel\.app$/.test(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Use the verified Vercel HTTPS deployment origin.")
  return url.origin
}

export async function checkPublicSite(browser, origin, demo) {
  const surface = origin.startsWith("https://")
    ? "Public HTTPS"
    : "Local preview"
  const asset = (path) =>
    fetch(origin + path, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    })
  const [landing, manifest, worker] = await Promise.all([
    asset("/"),
    asset("/manifest.webmanifest"),
    asset("/sw.js"),
  ])
  for (const response of [landing, manifest, worker])
    assert.equal(response.status, 200)
  assert.match(landing.headers.get("content-type"), /text\/html/)
  assert.equal(landing.headers.get("x-content-type-options"), "nosniff")
  assert.equal(landing.headers.get("x-frame-options"), "DENY")
  assert.equal(landing.headers.get("referrer-policy"), "no-referrer")
  assert.match(landing.headers.get("permissions-policy"), /camera=\(\)/)
  const config = await manifest.json()
  assert.equal(config.name, "Recover-IQ")
  assert.equal(config.display, "standalone")
  assert.ok(config.icons.length >= 2)
  assert.match(worker.headers.get("content-type"), /javascript/)
  assert.match(await worker.text(), /precacheAndRoute/)

  const publicContext = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  })
  try {
    const page = await publicContext.newPage()
    await page.goto(origin)
    await page
      .getByRole("heading", { name: "Recover-IQ", exact: true })
      .waitFor()
    await page.waitForFunction(
      () => Boolean(navigator.serviceWorker.controller),
      null,
      { timeout: 30000 },
    )
    await publicContext.setOffline(true)
    const offline = await page.reload()
    assert.ok(offline?.fromServiceWorker())
    await page
      .getByRole("heading", { name: "Recover-IQ", exact: true })
      .waitFor()
  } finally {
    await publicContext.close()
  }
  console.log(
    surface +
      " landing, headers, manifest, service worker and offline reload passed.",
  )

  const foreign = await demo.login("lotus", "l1")
  let foreignCase
  try {
    const { data, error } = await foreign
      .from("case_directory")
      .select("id")
      .limit(1)
      .single()
    assert.ifError(error)
    foreignCase = data.id
    assert.match(foreignCase, /^[a-f0-9-]{36}$/)
  } finally {
    await foreign.auth.signOut({ scope: "local" })
  }

  for (const role of ["executive", "l1", "l2", "agent", "borrower"]) {
    const mobile = role === "agent" || role === "borrower"
    const viewport = mobile
      ? { width: 390, height: 844 }
      : { width: 1366, height: 768 }
    const context = await browser.newContext({ viewport })
    try {
      const page = await context.newPage()
      const errors = []
      const cloudTraffic = []
      page.on("pageerror", (error) => errors.push(error.name))
      context.on("request", (request) => {
        const url = new URL(request.url())
        if (/^\/(?:auth|rest)\/v1\//.test(url.pathname))
          cloudTraffic.push(url.origin)
      })
      await page.goto(origin + "/" + role + "/cases")
      await page.waitForURL(origin + "/sign-in")
      await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor()
      await page
        .getByLabel("Email", { exact: true })
        .fill("cedar." + role + "@example.test")
      await page.getByLabel("Password", { exact: true }).fill(demo.password("cedar", role))
      await page.getByRole("button", { name: "Sign in", exact: true }).click()
      await page.waitForURL(origin + "/" + role)
      await page.getByRole("heading", { name: "Cases", exact: true }).waitFor()
      if (role === "borrower") {
        await page.getByRole("link", { name: "View & Pay", exact: true }).first().click()
      } else {
        await caseLinks(page).first().click()
      }
      await page
        .getByRole("heading", { name: "Case history", exact: true })
        .waitFor()
      await page.reload()
      await page
        .getByRole("heading", { name: "Case history", exact: true })
        .waitFor()
      if (role === "l1" || role === "l2" || role === "agent") {
        await page.getByRole("heading", { name: "Compliance Firewall", exact: true }).waitFor()
        await page.getByRole("button", { name: "Evaluate repayment reminder", exact: true }).waitFor()
      }
      if (role === "executive" || role === "l1" || role === "l2") {
        await openWorkspaceLink(page, "Reports")
        await page
          .getByRole("heading", { name: "Collection and cost", exact: true })
          .waitFor()
      } else if (role === "agent") {
        await openWorkspaceLink(page, "Field sync")
        await page
          .getByRole("heading", { name: "Field sync", exact: true })
          .waitFor()
      } else {
        await page.getByRole("link", { name: "Open payment simulator", exact: true }).click()
        await page.getByText("Hosted payment simulation — synthetic ledger only", { exact: true }).waitFor()
        await page.getByRole("button", { name: "Create simulation intent", exact: true }).waitFor()
      }
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      if (role === "l1") {
        await page.goto(origin + "/l1/cases/" + foreignCase)
        await page
          .getByText("Case unavailable for this account.", { exact: true })
          .waitFor()
      } else {
        await page.goto(origin + "/l1/intake")
        await page
          .getByRole("alert")
          .filter({ hasText: "Page unavailable" })
          .waitFor()
      }
      await page.getByRole("button", { name: "Sign out", exact: true }).click()
      await page.waitForURL(origin + "/sign-in")
      assert.ok(
        cloudTraffic.length > 0 &&
          cloudTraffic.every((host) => host === demo.origin),
      )
      assert.deepEqual(errors, [])
      console.log(
        surface +
          " " +
          role +
          " sign-in, protected routes, " +
          (mobile ? "mobile" : "desktop") +
          " layout and sign-out passed.",
      )
    } finally {
      await context.close()
    }
  }
}

export async function checkPublicRealtime(origin, demo, caseId, change) {
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(30000)
    let subscribed = false
    let received = false
    let reportRefreshed = false
    page.on("websocket", (socket) => {
      const url = new URL(socket.url())
      if (
        url.host !== new URL(demo.origin).host ||
        url.pathname !== "/realtime/v1/websocket"
      )
        return
      socket.on("framereceived", ({ payload }) => {
        const frame = String(payload)
        if (!frame.includes("operations-")) return
        if (frame.includes('"status":"ok"') && frame.includes("postgres_changes"))
          subscribed = true
        if (frame.includes('"type":"UPDATE"') && frame.includes(caseId))
          received = true
      })
    })
    page.on("response", (response) => {
      if (
        received &&
        response.ok() &&
        response.url() === demo.origin + "/rest/v1/rpc/operations_summary"
      )
        reportRefreshed = true
    })
    await page.goto(origin + "/sign-in")
    await page
      .getByLabel("Email", { exact: true })
      .fill("cedar.executive@example.test")
      await page.getByLabel("Password", { exact: true }).fill(demo.password("cedar", "executive"))
    await page.getByRole("button", { name: "Sign in", exact: true }).click()
    await page.waitForURL(origin + "/executive")
    await openWorkspaceLink(page, "Reports")
    const summary = page.getByRole("heading", { name: "Collection and cost" })
    await summary.waitFor()
    if (!subscribed)
      await page.waitForEvent("response", { predicate: () => subscribed })
    await change()
    if (!reportRefreshed)
      await page.waitForEvent("response", { predicate: () => reportRefreshed })
    await summary.waitFor()
    assert.ok(received && reportRefreshed)
    console.log(
      "Public HTTPS executive reports refreshed after a scoped cloud Realtime event.",
    )
  } finally {
    await browser.close()
  }
}
