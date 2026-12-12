import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { id, email } from "./local-demo.mjs"
import { seedSynthetic } from "./seed-synthetic.mjs"

async function main() {
  const project = process.argv[2]
  if (
    !/^[a-z0-9]{20}$/.test(project ?? "") ||
    process.env.RIQ_CONFIRM_SYNTHETIC_PROJECT !== project
  ) {
    throw Error(
      "Supply the dedicated synthetic project reference and match RIQ_CONFIRM_SYNTHETIC_PROJECT.",
    )
  }
  const host = process.env.RIQ_DB_HOST
  const cert = process.env.RIQ_DB_CA_FILE
  const key = process.env.RIQ_SUPABASE_PUBLISHABLE_KEY
  const admin = process.env.RIQ_SUPABASE_SERVICE_ROLE_KEY
  const dbPassword = process.env.RIQ_DB_PASSWORD
  const direct = host === "db." + project + ".supabase.co"
  if (
    (!direct && !/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host ?? "")) ||
    !dbPassword ||
    !cert ||
    !existsSync(cert) ||
    !/^sb_publishable_/.test(key ?? "") ||
    !admin
  ) {
    throw Error(
      "Provide the dedicated project's database host, CA, database password and Supabase keys privately.",
    )
  }
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    PGPASSWORD: dbPassword,
    PGSSLMODE: "verify-full",
    PGSSLROOTCERT: cert,
    PGCONNECT_TIMEOUT: "15",
  }
  const db = (sql) => {
    try {
      return execFileSync(
        "psql",
        [
          "-XwqAt",
          "-h",
          host,
          "-p",
          "5432",
          "-d",
          "postgres",
          "-U",
          direct ? "postgres" : "postgres." + project,
          "-v",
          "ON_ERROR_STOP=1",
        ],
        {
          input: sql,
          encoding: "utf8",
          env,
          timeout: 25000,
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim()
    } catch {
      throw Error(
        "Hosted database operation failed. Check the hostname, certificate, credentials and migration state.",
      )
    }
  }
  if (
    db(
      "select exists(select from public.organizations where id not in ('" +
        id("cedar") +
        "','" +
        id("lotus") +
        "') or name not in ('cedar Demo Cooperative','lotus Demo Cooperative'));",
    ) !== "f" ||
    db(
      "select exists(select from auth.users where email not like '%@example.test' or email is null);",
    ) !== "f"
  ) {
    throw Error("The target contains identities outside the synthetic fixture.")
  }
  const file = ".env.hosted-users." + project + ".local"
  const users = [
    "executive",
    "l1",
    "l1peer",
    "l1second",
    "l2",
    "agent",
    "agent2",
    "borrower",
    "borrower2",
  ].flatMap((role) => ["cedar", "lotus"].map((org) => email(org, role)))
  if (!existsSync(file)) {
    if (db("select exists(select from auth.users);") !== "f") {
      throw Error(
        "Recover the existing synthetic credential file before resuming provisioning.",
      )
    }
    writeFileSync(
      file,
      JSON.stringify(
        {
          fixtureKey: randomBytes(32).toString("hex"),
          passwords: Object.fromEntries(
            users.map((name) => [name, randomBytes(24).toString("base64url")]),
          ),
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    )
  }
  const stored = JSON.parse(readFileSync(file, "utf8"))
  if (
    !/^[0-9a-f]{64}$/.test(stored.fixtureKey) ||
    users.some(
      (name) => !/^[A-Za-z0-9_-]{32}$/.test(stored.passwords?.[name] ?? ""),
    )
  ) {
    throw Error("Synthetic credential file is incomplete.")
  }
  await seedSynthetic({
    config: { url: "https://" + project + ".supabase.co", key, admin },
    db,
    enrollRetention: true,
    fixtureKey: Buffer.from(stored.fixtureKey, "hex"),
    passwordFor: (org, role) => stored.passwords[email(org, role)],
  })
  console.log(
    "Synthetic users provisioned. Credentials are in the ignored " +
      file +
      " file.",
  )
  console.log("Cedar sandbox organization UUID " + id("cedar"))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
