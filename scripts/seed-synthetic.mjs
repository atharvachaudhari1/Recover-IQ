import { randomBytes, createCipheriv } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import { demoPolicy } from "./demo-policy.mjs"
import { id, email, options, envelope, record } from "./local-demo.mjs"

export async function seedSynthetic({
  config,
  db,
  passwordFor,
  fixtureKey,
  enrollRetention = false,
}) {
  async function login(_config, org, role) {
    const client = createClient(config.url, config.key, options)
    const { error } = await client.auth.signInWithPassword({
      email: email(org, role),
      password: passwordFor(org, role),
    })
    if (error) throw Error("Synthetic fixture sign-in failed.")
    return client
  }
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
      "l1second",
      "l2",
      "agent",
      "agent2",
      "borrower",
      "borrower2",
    ]) {
      const subject = id(org + "/user/" + name),
        member = id(org + "/member/" + name)
      const role = name.startsWith("l1")
        ? "l1"
        : name === "borrower2"
          ? "borrower"
          : name === "agent2"
            ? "agent"
            : name
      const password = passwordFor(org, name)
      if (!db(`select 1 from auth.users where id='${subject}'`)) {
        const { error } = await admin.auth.admin.createUser({
          id: subject,
          email: email(org, name),
          password,
          email_confirm: true,
        })
        if (error) throw Error("Synthetic provisioning action failed.")
      }
      db(
        `insert into memberships(id,org_id,user_id,role) values('${member}','${orgId}','${subject}','${role}') on conflict do nothing;`,
      )
      if (["executive", "l1", "l2"].includes(role)) {
        for (const n of name === "executive" || name === "l1"
          ? [1, 2]
          : name === "l1second"
            ? [2]
            : [1])
          db(
            `insert into membership_scopes(org_id,membership_id,branch_id,portfolio_id) values('${orgId}','${member}','${id(org + "/branch" + n)}','${id(org + "/portfolio" + n)}') on conflict do nothing;`,
          )
      }
      if (role === "agent")
        db(`insert into agent_profiles(org_id,membership_id,display_alias,pins,languages,skills,
        available_from,available_until,max_effort,min_dpd,max_dpd,max_risk)
        values('${orgId}','${member}','${name === "agent" ? "Field agent A" : "Field agent B"}',
          array['400001'],array['en','hi'],array['field'],now()-interval '1 day',now()+interval '30 days',3,0,240,100)
        on conflict(membership_id) do update set available_until=excluded.available_until;
        update agent_profiles set display_alias='Field agent A',pins=array['400001'],languages=array['en','hi'],
          skills=array['field'],available_from=now()-interval '1 day',max_effort=3,max_dpd=240
        where membership_id='${member}' and display_alias='Demo field agent';
        insert into membership_scopes(org_id,membership_id,branch_id,portfolio_id)
        values('${orgId}','${member}','${id(org + "/branch1")}','${id(org + "/portfolio1")}') on conflict do nothing;`)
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
    if (result.error) throw Error("Synthetic import failed.")
    const secondScope = {
      ...envelope(org, org + "/second-scope", [record("B001", "P005", "105")]),
      p_branch: id(org + "/branch2"),
      p_portfolio: id(org + "/portfolio2"),
    }
    const additional = await staff.rpc("import_cases", secondScope)
    if (additional.error) throw Error("Synthetic second-scope import failed.")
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
      insert into assignments(org_id,case_id,agent_id,effort,reason)
      select c.org_id,c.id,'${id(org + "/member/agent")}',1,'seed'
      from cases c join loan_accounts a on a.org_id=c.org_id and a.id=c.account_id
      where a.org_id='${orgId}' and a.account_ref='A001'
        and not exists(select from assignments x where x.org_id=c.org_id and x.case_id=c.id)
      on conflict do nothing;
      insert into case_inputs(org_id,case_id,missed_emi_count,missed_emi_minor,pin,language,required_skills)
      select c.org_id,c.id,case a.account_ref when 'A001' then 2 else 4 end,
        case a.account_ref when 'A001' then 110000 else 200000 end,'400001','en',array['field']
      from cases c join loan_accounts a on a.org_id=c.org_id and a.id=c.account_id
      where a.org_id='${orgId}' and a.account_ref in ('A001','A002','A003','B001')
      on conflict do nothing;
      insert into contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
      select b.org_id,b.id,ch,'repayment_reminder',true,now()+interval '30 days'
      from borrowers b cross join unnest(array['sms','email','whatsapp','call','visit']) as ch
      where b.org_id='${orgId}' and b.source_key in ('P001','P002')
      on conflict do nothing;
      insert into contact_preferences(org_id,borrower_id,channel,purpose,permitted,expires_at)
      select org_id,id,'visit','field_location_evidence',true,now()+interval '30 days'
      from borrowers where org_id='${orgId}' and source_key in ('P001','P002')
      on conflict do nothing;
      insert into borrower_geo(org_id,borrower_id,state_name,city_name,sentiment_permitted)
      select org_id,id,'Synthetic Region',
        case source_key when 'P005' then 'River Ward' else 'Cedar Ward' end,true
      from borrowers where org_id='${orgId}' and source_key in ('P001','P002','P005')
      on conflict do nothing;`)
    for (const n of [1, 2]) {
      const branch = id(org + "/branch" + n)
      const portfolio = id(org + "/portfolio" + n)
      if (
        db(
          `select 1 from policy_versions where org_id='${orgId}' and branch_id='${branch}' and state='active' and expires_at>now()`,
        )
      )
        continue
      const { data: policy, error } = await staff.rpc("propose_policy", {
        p_org: orgId,
        p_branch: branch,
        p_portfolio: portfolio,
        p_config: demoPolicy,
        p_expires: new Date(Date.now() + 30 * 86400000).toISOString(),
      })
      if (error) throw Error("Synthetic provisioning action failed.")
      const reviewer = await login(config, org, n === 1 ? "l1peer" : "l1second")
      const approved = await reviewer.rpc("approve_policy", { p_id: policy })
      if (approved.error) throw Error("Synthetic policy activation failed.")
      if (approved.data?.outcome !== "activated")
        throw Error("Synthetic policy activation failed.")
    }
    if (enrollRetention) {
      db(
        `insert into riq_private.synthetic_enrollment(org_id) values('${orgId}') on conflict do nothing;`,
      )
    }
  }
}
