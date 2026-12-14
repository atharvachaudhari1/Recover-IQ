import { createHmac, randomUUID } from "node:crypto"
import { pathToFileURL } from "node:url"
import { db, runtime } from "./local-demo.mjs"

const uuidFormat =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export function signedSandboxEvent(raw, signatureOverride) {
  const key = db(
    "select encode(secret,'hex') from riq_private.sandbox_signing where singleton",
  )
  if (!/^[a-f0-9]{64}$/.test(key))
    throw new Error("Missing local simulator key.")
  const signature =
    signatureOverride ??
    createHmac("sha256", Buffer.from(key, "hex")).update(raw).digest("hex")
  const hex = Buffer.from(raw, "utf8").toString("hex")
  const signatureHex = Buffer.from(signature, "utf8").toString("hex")
  return JSON.parse(
    db(`select riq_private.ingest_sandbox_payment(convert_from(decode('${hex}','hex'),'UTF8'),
    convert_from(decode('${signatureHex}','hex'),'UTF8'));`),
  )
}
export function sandboxBody(intent, options = {}) {
  if (!uuidFormat.test(intent)) throw new Error("Expected a local intent UUID.")
  const amount = db(
    `select amount_minor from public.payment_intents where id='${intent}'`,
  )
  if (!amount) throw new Error("No local payment intent matched that UUID.")
  return {
    issuer: "recover-iq-local-sandbox-v1",
    event_id: randomUUID(),
    financial_id: randomUUID(),
    intent_id: intent,
    kind: "capture",
    amount_minor: amount,
    currency: "INR",
    effective_at: new Date().toISOString(),
    ...options,
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runtime()
  const [intent, kind = "capture", third, fourth] = process.argv.slice(2)
  if (!intent || !["capture", "refund", "failed"].includes(kind)) {
    console.error(
      "Usage: npm run demo:payment -- INTENT_UUID [capture|failed|refund CAPTURE_FINANCIAL_UUID AMOUNT_MINOR]",
    )
    process.exitCode = 2
  } else {
    const body = sandboxBody(intent, { kind })
    if (kind === "refund") {
      if (
        !uuidFormat.test(third ?? "") ||
        !/^[1-9][0-9]{0,14}$/.test(fourth ?? "")
      )
        throw new Error("Provide capture UUID and refund amount in paise.")
      body.reverses_financial_id = third
      body.amount_minor = fourth
    }
    const result = signedSandboxEvent(JSON.stringify(body))
    console.log(JSON.stringify({ result, financial_id: body.financial_id }))
  }
}
