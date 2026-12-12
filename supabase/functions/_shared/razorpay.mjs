import {
  database,
  digest,
  HttpError,
  json,
  parse,
  readBody,
  uuid,
  verifyHmac,
} from "./http.mjs"

const api = "https://api.razorpay.com/v1"
const paymentId = /^pay_[A-Za-z0-9]+$/
const orderId = /^order_[A-Za-z0-9]+$/
const linkId = /^plink_[A-Za-z0-9]+$/
const refundId = /^rfnd_[A-Za-z0-9]+$/
const amount = (x) => Number.isSafeInteger(x) && x > 0 && x <= 999999999999999
const entity = (payload, key) => payload?.[key]?.entity
const checkoutUrl = (url) =>
  typeof url === "string" && /^https:\/\/rzp\.io\/[A-Za-z0-9/_-]+$/.test(url)

function sandbox(env) {
  const id = env("RAZORPAY_TEST_KEY_ID")
  const secret = env("RAZORPAY_TEST_KEY_SECRET")
  const account = env("RAZORPAY_TEST_ACCOUNT_ID")
  const org = env("RIQ_SANDBOX_ORG_ID")
  if (
    env("RIQ_MODE") !== "external_sandbox" ||
    !/^rzp_test_[A-Za-z0-9]+$/.test(id ?? "") ||
    !secret ||
    !/^acc_[A-Za-z0-9]+$/.test(account ?? "") ||
    !uuid.test(org ?? "")
  ) {
    throw new HttpError(503, "Razorpay Test Mode is unavailable")
  }
  return { id, secret, account, org }
}

async function provider(request, config, path, body) {
  const response = await request(api + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + btoa(config.id + ":" + config.secret),
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  })
  if (!response.ok)
    throw new HttpError(503, "Provider request requires reconciliation")
  return response.json()
}

async function checkout(request, config, db, fetcher) {
  const subject = await db.subject(request.headers.get("authorization"))
  const input = parse(await readBody(request, 4096))
  if (
    !uuid.test(input?.case_id ?? "") ||
    !uuid.test(input?.operation_id ?? "") ||
    !amount(input?.amount_minor) ||
    input.amount_minor < 100 ||
    !["order", "link"].includes(input.kind)
  ) {
    throw new HttpError(400, "Invalid checkout request")
  }
  const reservation = await db.rpc("reserve_test_checkout", {
    p_case: input.case_id,
    p_operation: input.operation_id,
    p_amount: input.amount_minor,
    p_kind: input.kind,
    p_org: config.org,
    p_subject: subject,
  })
  if (reservation.outcome === "permission_denied")
    throw new HttpError(403, "Payment scope unavailable")
  if (!["reserved", "ready"].includes(reservation.outcome)) {
    return json({ outcome: reservation.outcome }, 409)
  }
  if (reservation.outcome === "reserved") {
    const body = { amount: reservation.amount_minor, currency: "INR" }
    const isLink = input.kind === "link"
    const providerBody = isLink
      ? {
          ...body,
          reference_id: reservation.intent_id,
          expire_by: reservation.expires_at,
          accept_partial: false,
          notify: { sms: false, email: false },
          reminder_enable: false,
          description: "Recover-IQ synthetic test payment",
        }
      : {
          ...body,
          receipt: reservation.intent_id,
          partial_payment: false,
          notes: { integration: "recover_iq_test" },
        }
    const created = await provider(
      fetcher,
      config,
      isLink ? "/payment_links" : "/orders",
      providerBody,
    )
    if (
      !(isLink ? linkId : orderId).test(created?.id ?? "") ||
      created.amount !== body.amount ||
      created.currency !== body.currency ||
      (isLink &&
        (!checkoutUrl(created.short_url) ||
          created.reference_id !== reservation.intent_id)) ||
      (!isLink && created.receipt !== reservation.intent_id)
    ) {
      throw new HttpError(502, "Provider response requires reconciliation")
    }
    const bound = await db.rpc("bind_test_checkout", {
      p_intent: reservation.intent_id,
      p_provider_id: created.id,
      p_url: isLink ? created.short_url : null,
    })
    if (bound !== true)
      throw new HttpError(503, "Checkout binding requires reconciliation")
    reservation.provider_id = created.id
    reservation.checkout_url = isLink ? created.short_url : null
  }
  return json({
    outcome: "ready",
    mode: "razorpay_test",
    intent_id: reservation.intent_id,
    provider_id: reservation.provider_id,
    checkout_url: reservation.checkout_url,
    amount_minor: reservation.amount_minor,
    key_id: config.id,
  })
}

async function webhook(request, config, db, env, fetcher) {
  const bytes = await readBody(request, 128 * 1024)
  if (
    !(await verifyHmac(
      bytes,
      env("RAZORPAY_TEST_WEBHOOK_SECRET"),
      request.headers.get("x-razorpay-signature"),
    ))
  ) {
    throw new HttpError(401, "Webhook signature rejected")
  }
  const event = parse(bytes)
  const eventId = request.headers.get("x-razorpay-event-id")
  if (
    event?.account_id !== config.account ||
    !/^[A-Za-z0-9_-]{1,150}$/.test(eventId ?? "") ||
    !Number.isSafeInteger(event.created_at) ||
    event.created_at < 1 ||
    event.created_at > 4102444800
  ) {
    throw new HttpError(400, "Webhook identity rejected")
  }
  const payload = event.payload
  const params = {
    p_org: config.org,
    p_account: config.account,
    p_event: eventId,
    p_digest: await digest(bytes),
    p_effective: new Date(event.created_at * 1000).toISOString(),
    p_reverses: null,
    p_checkout: null,
  }
  if (["payment.captured", "payment_link.paid"].includes(event.event)) {
    const paid = entity(payload, "payment")
    const link = entity(payload, "payment_link")
    if (
      !paymentId.test(paid?.id ?? "") ||
      !orderId.test(paid?.order_id ?? "") ||
      paid.status !== "captured" ||
      paid.currency !== "INR" ||
      !amount(paid.amount) ||
      (event.event === "payment_link.paid" &&
        (!linkId.test(link?.id ?? "") ||
          link.status !== "paid" ||
          link.amount !== paid.amount ||
          link.amount_paid !== paid.amount ||
          link.currency !== "INR" ||
          entity(payload, "order")?.id !== paid.order_id))
    ) {
      throw new HttpError(400, "Captured payment rejected")
    }
    const checked = await provider(fetcher, config, "/payments/" + paid.id)
    if (
      checked.id !== paid.id ||
      checked.order_id !== paid.order_id ||
      checked.amount !== paid.amount ||
      checked.currency !== "INR" ||
      checked.captured !== true
    )
      throw new HttpError(400, "Test payment mismatch")
    Object.assign(params, {
      p_kind: "capture",
      p_financial: paid.id,
      p_amount: paid.amount,
      p_checkout: event.event === "payment_link.paid" ? link.id : paid.order_id,
    })
  } else if (event.event === "refund.processed") {
    const refund = entity(payload, "refund")
    if (
      !refundId.test(refund?.id ?? "") ||
      !paymentId.test(refund?.payment_id ?? "") ||
      refund.status !== "processed" ||
      refund.currency !== "INR" ||
      !amount(refund.amount)
    ) {
      throw new HttpError(400, "Processed refund rejected")
    }
    const checked = await provider(fetcher, config, "/refunds/" + refund.id)
    if (
      checked.id !== refund.id ||
      checked.payment_id !== refund.payment_id ||
      checked.amount !== refund.amount ||
      checked.currency !== "INR" ||
      checked.status !== "processed"
    )
      throw new HttpError(400, "Test refund mismatch")
    Object.assign(params, {
      p_kind: "refund",
      p_financial: refund.id,
      p_amount: refund.amount,
      p_reverses: refund.payment_id,
    })
  } else return json({ outcome: "ignored_event" })

  const posted = await db.rpc("accept_test_gateway_event", params)
  if (
    posted.outcome === "await_capture" ||
    (posted.outcome === "unknown_checkout" &&
      event.event === "payment_link.paid")
  ) {
    return json({ outcome: posted.outcome }, 503)
  }
  if (
    posted.outcome === "unknown_checkout" &&
    event.event === "payment.captured"
  ) {
    const order = await provider(
      fetcher,
      config,
      "/orders/" + params.p_checkout,
    )
    if (
      order.id === params.p_checkout &&
      uuid.test(order.receipt ?? "") &&
      order.notes?.integration === "recover_iq_test"
    ) {
      return json({ outcome: "binding_pending" }, 503)
    }
  }
  return json({ outcome: posted.outcome })
}

export function razorpayHandler(env, fetcher = fetch) {
  return async (request) => {
    const path = new URL(request.url).pathname
    const hook = path.endsWith("/webhook")
    const checkoutRequest = path.endsWith("/checkout")
    const origin = request.headers.get("origin")
    const allowed = env("RIQ_APP_ORIGIN")
    const headers =
      allowed && origin === allowed
        ? {
            "Access-Control-Allow-Origin": allowed,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers":
              "authorization, apikey, content-type, x-client-info",
            Vary: "Origin",
          }
        : {}
    try {
      if (!checkoutRequest && !hook)
        throw new HttpError(404, "Unknown endpoint")
      if (checkoutRequest && origin && origin !== allowed)
        throw new HttpError(403, "Origin unavailable")
      if (checkoutRequest && request.method === "OPTIONS")
        return new Response(null, { status: 204, headers })
      if (request.method !== "POST")
        throw new HttpError(405, "Method unavailable")
      const config = sandbox(env)
      const db = database(env, fetcher)
      const result = hook
        ? await webhook(request, config, db, env, fetcher)
        : await checkout(request, config, db, fetcher)
      for (const [name, value] of Object.entries(headers))
        result.headers.set(name, value)
      return result
    } catch (error) {
      return error instanceof HttpError
        ? json({ error: error.message }, error.status, headers)
        : json({ error: "Integration temporarily unavailable" }, 503, headers)
    }
  }
}
