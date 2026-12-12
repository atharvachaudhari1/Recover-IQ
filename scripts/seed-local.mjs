import { randomBytes, createCipheriv } from "node:crypto"
import { existsSync, writeFileSync, readFileSync } from "node:fs"
import { createClient } from "@supabase/supabase-js"
import {
  runtime,
  db,
  id,
  email,
  options,
  login,
  envelope,
  record,
} from "./local-demo.mjs"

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
const admin = createClient(config.url, config.admin, options)
for (const org of ["cedar", "lotus"]) {
  const orgId = id(org)
  db(
    `insert into organizations(id,name) values('${orgId}','${org} Demo Cooperative') on conflict do nothing;`,
  )
  for (const n of [1, 2]) {
    db(`insert into branches(id,org_id,code) values('${id(org + "/branch" + n)}','${orgId}','Branch ${n}') on conflict do nothing;
        insert into portfolios(id,org_id,code) values('${id(org + "/portfolio" + n)}','${orgId}','Portfolio ${n}') on conflict do nothing;`)
  }
  for (const name of [
    "executive",
    "l1",
    "l1peer",
    "l2",
    "agent",
    "borrower",
    "borrower2",
  ]) {
    const subject = id(org + "/user/" + name),
      member = id(org + "/member/" + name)
    const role =
      name === "l1peer" ? "l1" : name === "borrower2" ? "borrower" : name
    if (!db(`select 1 from auth.users where id='${subject}'`)) {
      const { error } = await admin.auth.admin.createUser({
        id: subject,
        email: email(org, name),
        password,
        email_confirm: true,
      })
      if (error) throw error
    }
    db(
      `insert into memberships(id,org_id,user_id,role) values('${member}','${orgId}','${subject}','${role}') on conflict do nothing;`,
    )
    if (["executive", "l1", "l2"].includes(role)) {
      for (const n of name === "executive" || name === "l1" ? [1, 2] : [1])
        db(
          `insert into membership_scopes(org_id,membership_id,branch_id,portfolio_id) values('${orgId}','${member}','${id(org + "/branch" + n)}','${id(org + "/portfolio" + n)}') on conflict do nothing;`,
        )
    }
    if (role === "agent")
      db(
        `insert into agent_profiles(org_id,membership_id,display_alias) values('${orgId}','${member}','Demo field agent') on conflict do nothing;`,
      )
  }
  const staff = await login(config, org, "l1")
  const rows = [
    record("A001", "P001"),
    record("A002", "P001", "60"),
    record("A003", "P002", "90"),
    record("a001", "P001"),
    record("BAD", "P003", "invalid"),
  ]
  const result = await staff.rpc(
    "import_cases",
    envelope(org, org + "/seed", rows),
  )
  if (result.error) throw result.error
  const secondScope = {
    ...envelope(org, org + "/second-scope", [record("B001", "P005", "105")]),
    p_branch: id(org + "/branch2"),
    p_portfolio: id(org + "/portfolio2"),
  }
  const additional = await staff.rpc("import_cases", secondScope)
  if (additional.error) throw additional.error
  const nonce = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", fixtureKey, nonce)
  const ciphertext = Buffer.concat([
    nonce,
    cipher.update("Synthetic protected fixture", "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  db(`insert into borrower_private(org_id,borrower_id,encrypted_details)
      select org_id,id,decode('${ciphertext.toString("hex")}','hex') from borrowers
      where org_id='${orgId}' and source_key='P001' on conflict do nothing;`)
  db(`update borrowers set portal_member_id=case source_key when 'P001' then '${id(org + "/member/borrower")}'::uuid else '${id(org + "/member/borrower2")}'::uuid end
      where org_id='${orgId}' and source_key in ('P001','P002') and portal_member_id is null;
      update cases set assigned_member_id='${id(org + "/member/agent")}' where assigned_member_id is null and account_id in
        (select id from loan_accounts where org_id='${orgId}' and account_ref='A001');`)
}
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
