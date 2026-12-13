import assert from "node:assert/strict"
import { chromium } from "playwright-core"
import { preview } from "vite"
import { checkPhase9Browser } from "./phase9-browser.mjs"
import { hostedDemo, hostedWorker } from "./hosted-demo.mjs"
import { hostedPostgres } from "./hosted-postgres.mjs"
import { checkPublicSite, vercelOrigin } from "./public-site-check.mjs"

const readOnly = process.argv.includes("--read-only")
const [project, deploymentUrl] = process.argv.slice(2).filter((arg) => arg !== "--read-only")
if (readOnly && !deploymentUrl)
  throw Error("Provide the Vercel deployment URL for the hosted smoke test.")
const demo = hostedDemo(project)
const port = 47628
const deployment = deploymentUrl ? vercelOrigin(deploymentUrl) : undefined
const server = deployment
  ? undefined
  : await preview({
      mode: "hosted",
      preview: { host: "127.0.0.1", port, strictPort: true },
    })
let browser
try {
  browser = await chromium.launch({ channel: "chrome", headless: true })
  if (deployment) await checkPublicSite(browser, deployment, demo)
  if (!readOnly) {
    const worker = hostedWorker(project)
    const db = hostedPostgres(project)
    await checkPhase9Browser(browser, deployment ?? "http://127.0.0.1:" + port, {
      origin: demo.origin,
      db,
      staff: () => demo.login("cedar", "l1"),
      password: (identity) => demo.password("cedar", identity),
      async settle(intent) {
        const response = await worker("/simulate-payment", { intent_id: intent })
        assert.equal(
          response.status,
          200,
          "Hosted payment worker rejected the synthetic intent.",
        )
        return response.json()
      },
    })
  }
} finally {
  await browser?.close()
  await server?.close()
}
