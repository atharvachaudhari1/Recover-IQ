import {
  database,
  equalSecret,
  HttpError,
  json,
  parse,
  readBody,
  uuid,
  verifyHmac,
} from "./http.mjs"

const reference = /^[A-Za-z0-9_.=+/-]{1,240}$/
const statuses = ["sent", "failed", "delivered", "read"]

function configuration(env) {
  const mode = env("RIQ_MODE")
  const org = env("RIQ_SANDBOX_ORG_ID")
  if (
    !["hosted_synthetic", "external_sandbox"].includes(mode) ||
    !uuid.test(org ?? "")
  ) {
    throw new HttpError(503, "Synthetic worker unavailable")
  }
  const channel = {
    whatsapp: env("RIQ_WHATSAPP_ADAPTER") ?? "off",
    sms: env("RIQ_SMS_ADAPTER") ?? "off",
    email: env("RIQ_EMAIL_ADAPTER") ?? "off",
  }
  for (const [name, adapter] of Object.entries(channel)) {
    if (
      !["off", "local"].includes(adapter) &&
      !(
        name === "whatsapp" &&
        adapter === "cloud_test" &&
        mode === "external_sandbox"
      )
    ) {
      throw new HttpError(503, "Unsupported delivery configuration")
    }
  }
  const whatsapp = channel.whatsapp === "cloud_test"
  const disabled = Object.keys(channel).filter(
    (name) => channel[name] === "off",
  )
  if (!whatsapp) return { mode, org, whatsapp, disabled }

  const phone = env("WHATSAPP_TEST_PHONE_NUMBER_ID")
  const recipient = env("WHATSAPP_TEST_RECIPIENT")
  const template = env("WHATSAPP_TEST_TEMPLATE")
  const templateRevision = env("WHATSAPP_POLICY_TEMPLATE")
  const language = env("WHATSAPP_TEST_LANGUAGE") ?? "en_US"
  const version = env("WHATSAPP_GRAPH_VERSION")
  const token = env("WHATSAPP_TEST_TOKEN")
  const appSecret = env("WHATSAPP_APP_SECRET")
  const verifyToken = env("WHATSAPP_VERIFY_TOKEN")
  if (
    !/^\d{5,25}$/.test(phone ?? "") ||
    !/^[1-9]\d{7,14}$/.test(recipient ?? "") ||
    !/^[a-z][a-z0-9_]{0,127}$/.test(template ?? "") ||
    !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language) ||
    !/^demo-v[1-9]\d{0,5}$/.test(templateRevision ?? "") ||
    !/^v\d{1,3}\.\d{1,3}$/.test(version ?? "") ||
    !token ||
    !appSecret ||
    !verifyToken
  ) {
    throw new HttpError(503, "WhatsApp test configuration incomplete")
  }
  return {
    mode,
    org,
    whatsapp,
    disabled,
    phone,
    recipient,
    template,
    templateRevision,
    language,
    version,
    token,
    appSecret,
    verifyToken,
  }
}

async function sendTest(config, job, fetcher) {
  if (!uuid.test(job.case_id ?? "") || job.template !== config.templateRevision)
    return { p_state: "review" }
  try {
    const response = await fetcher(
      "https://graph.facebook.com/" +
        config.version +
        "/" +
        config.phone +
        "/messages",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + config.token,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(6500),
        redirect: "error",
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: config.recipient,
          type: "template",
          template: {
            name: config.template,
            language: { code: config.language },
            components: [
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: job.case_id + "/pay" }],
              },
            ],
          },
        }),
      },
    )
    if (response.status === 429) return { p_state: "retry" }
    if (response.ok) {
      const ref = (await response.json())?.messages?.[0]?.id
      if (reference.test(ref ?? "")) return { p_state: "accepted", p_ref: ref }
    }
  } catch {
    // The provider may have accepted an interrupted request.
  }
  return { p_state: "review" }
}

async function run(config, db, fetcher) {
  const jobs = await db.rpc("pending_contact_jobs", { p_org: config.org })
  if (!Array.isArray(jobs)) throw new HttpError(503, "Worker queue unavailable")
  const results = {}
  // Bound remote work per invocation and leave excess ready rows for the next minute.
  for (const job of jobs.slice(0, 8)) {
    const claim = await db.rpc("claim_contact_job", {
      p_job: job,
      p_sandbox_org: config.org,
      p_whatsapp: config.whatsapp,
      p_disabled: config.disabled,
    })
    let state = claim.state
    if (claim.claim_id) {
      state = await db.rpc("finish_contact_job", {
        p_job: job,
        p_claim: claim.claim_id,
        ...(await sendTest(config, claim, fetcher)),
      })
    } else if (state === "sending") {
      await db.rpc("expire_contact_claim", { p_job: job, p_org: config.org })
    }
    results[state] = (results[state] ?? 0) + 1
  }
  return json({
    dispatch: results,
    maintenance: await db.rpc("run_demo_maintenance", { p_org: config.org }),
  })
}

async function whatsappWebhook(request, config, db) {
  if (!config.whatsapp) throw new HttpError(404, "Route unavailable")
  if (request.method === "GET") {
    const p = new URL(request.url).searchParams
    const challenge = p.get("hub.challenge")
    if (
      p.get("hub.mode") !== "subscribe" ||
      !/^\d{1,32}$/.test(challenge ?? "") ||
      !(await equalSecret(p.get("hub.verify_token"), config.verifyToken))
    ) {
      throw new HttpError(403, "Challenge rejected")
    }
    return new Response(challenge, {
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
    })
  }
  if (request.method !== "POST") throw new HttpError(405, "Method unavailable")
  const bytes = await readBody(request, 128 * 1024)
  const sig = request.headers.get("x-hub-signature-256")
  if (
    !sig?.startsWith("sha256=") ||
    !(await verifyHmac(bytes, config.appSecret, sig.slice(7)))
  ) {
    throw new HttpError(401, "Webhook signature rejected")
  }
  const payload = parse(bytes)
  if (payload?.object !== "whatsapp_business_account")
    return json({ matched: 0 })
  let matched = 0
  let pending = false
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (
        change.field !== "messages" ||
        change.value?.metadata?.phone_number_id !== config.phone
      )
        continue
      for (const item of change.value.statuses ?? []) {
        if (
          item.recipient_id !== config.recipient ||
          !reference.test(item.id ?? "") ||
          !statuses.includes(item.status)
        )
          continue
        const recorded = await db.rpc("record_contact_delivery", {
          p_org: config.org,
          p_ref: item.id,
          p_status: item.status,
        })
        if (recorded) matched++
        else pending = true
      }
    }
  }
  // A callback can race the worker recording acceptance.
  if (pending) throw new HttpError(503, "Delivery reference pending")
  return json({ matched })
}

export function deliveryHandler(env, fetcher = fetch) {
  return async (request) => {
    try {
      const config = configuration(env)
      const path = new URL(request.url).pathname.split("/").at(-1)
      if (path === "whatsapp")
        return await whatsappWebhook(request, config, database(env, fetcher))
      if (
        request.method !== "POST" ||
        !["run", "rescore", "checkpoint", "simulate-payment"].includes(path)
      ) {
        throw new HttpError(404, "Route unavailable")
      }
      const secret = env("RIQ_WORKER_SECRET")
      if (
        !secret ||
        secret.length < 32 ||
        !(await equalSecret(
          request.headers.get("authorization"),
          "Bearer " + secret,
        ))
      ) {
        throw new HttpError(401, "Worker authorization required")
      }
      const db = database(env, fetcher)
      if (path === "run") return await run(config, db, fetcher)
      if (path === "checkpoint") {
        return json(await db.rpc("demo_checkpoint_head", { p_org: config.org }))
      }
      if (path === "simulate-payment") {
        if (config.mode !== "hosted_synthetic")
          throw new HttpError(404, "Hosted simulator unavailable")
        const { intent_id } = parse(await readBody(request, 1024)) ?? {}
        if (!uuid.test(intent_id ?? ""))
          throw new HttpError(400, "Invalid intent")
        return json(
          await db.rpc("capture_hosted_demo_payment", {
            p_org: config.org,
            p_intent: intent_id,
          }),
        )
      }
      const { case_id } = parse(await readBody(request, 1024)) ?? {}
      if (!uuid.test(case_id ?? "")) throw new HttpError(400, "Invalid case")
      return json({
        rescored: await db.rpc("rescore_demo_case", {
          p_org: config.org,
          p_case: case_id,
        }),
      })
    } catch (error) {
      if (error instanceof HttpError)
        return json({ error: error.message }, error.status)
      return json({ error: "Worker action unavailable" }, 503)
    }
  }
}
