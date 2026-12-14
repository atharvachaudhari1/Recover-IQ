import { randomBytes } from "node:crypto"
import { existsSync, writeFileSync, readFileSync } from "node:fs"
import { runtime, db } from "./local-demo.mjs"
import { seedSynthetic } from "./seed-synthetic.mjs"

const config = runtime()
if (!existsSync(".env.demo.local"))
  writeFileSync(".env.demo.local", randomBytes(24).toString("base64url"), {
    flag: "wx",
    mode: 0o600,
  })
const password = readFileSync(".env.demo.local", "utf8").trim()
if (!existsSync(".env.seed-key.local"))
  writeFileSync(".env.seed-key.local", randomBytes(32), {
    flag: "wx",
    mode: 0o600,
  })
const fixtureKey = readFileSync(".env.seed-key.local")
await seedSynthetic({ config, db, passwordFor: () => password, fixtureKey })
const env =
  "VITE_SUPABASE_URL=" +
  config.url +
  "\nVITE_SUPABASE_PUBLISHABLE_KEY=" +
  config.key +
  "\n"
if (
  existsSync(".env.development.local") &&
  readFileSync(".env.development.local", "utf8") !== env
)
  throw Error(
    "Existing .env.development.local differs; preserve it before selecting this demo.",
  )
writeFileSync(".env.development.local", env)
console.log(
  "Local demo ready. Sign in with cedar.l1@example.test and the password in the ignored .env.demo.local file.",
)
