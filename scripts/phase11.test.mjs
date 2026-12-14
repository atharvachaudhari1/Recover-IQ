import assert from "node:assert/strict"
import { after, test } from "node:test"
import { createServer } from "vite"

const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false },
})
after(() => server.close())

const { buildReadableRefs, formatINR, paiseFromRupees, paiseStringFromRupees } =
  await server.ssrLoadModule("/src/utils/format.ts")
const { parsePolicyConfig, serializePolicyConfig } = await server.ssrLoadModule(
  "/src/utils/policySchema.ts",
)

test("rupee input and displayed minor units preserve exact paise", () => {
  assert.equal(paiseFromRupees("0.29"), 29)
  assert.equal(paiseFromRupees("₹1,25,000.01"), 12500001)
  assert.equal(
    paiseFromRupees("90,071,992,547,409.91"),
    Number.MAX_SAFE_INTEGER,
  )
  assert.equal(paiseFromRupees("90,071,992,547,409.92"), null)
  assert.equal(
    paiseStringFromRupees("90,071,992,547,409.92"),
    "9007199254740992",
  )
  assert.equal(formatINR("9007199254740992"), "₹9,00,71,99,25,47,409.92")
  assert.equal(formatINR("-1"), "-₹0.01")
  for (const invalid of [
    "1,23",
    "1..20",
    "1.009",
    "1e3",
    "-0.50",
    "Infinity",
  ]) {
    assert.equal(paiseFromRupees(invalid), null)
  }
  assert.equal(paiseFromRupees("0.00"), null)
  assert.equal(paiseFromRupees("0.00", 0), 0)
})

test("visible case references disambiguate prefix collisions independently of order", () => {
  const ids = [
    "aabbcc11-1111-1111-1111-111111111111",
    "aabbcc11-2222-2222-2222-222222222222",
    "aabbcc11-2222-2222-2222-333333333333",
  ]
  const refs = buildReadableRefs(ids)
  assert.equal(new Set(refs.values()).size, ids.length)
  assert.deepEqual(refs, buildReadableRefs([...ids].reverse()))
  assert.equal(refs.get(ids[0]), "CASE-AABBCC1111")
})

test("structured policy edits round-trip unfamiliar top-level and nested settings", () => {
  const raw = {
    weights: { dpd: 71, future_factor: { enabled: true }, other_numeric: 12 },
    templates: { sms: "demo-v5", future_channel: ["a", "b"] },
    allocation_weights: { custom: { level: 3 } },
    maxima: { custom: "unbounded" },
    future_policy: { cap: 2, flags: ["review"] },
  }
  const parsed = parsePolicyConfig(raw)
  const candidate = serializePolicyConfig({ ...parsed, high: 70 })
  assert.equal(candidate.weights.dpd, 71)
  assert.equal(candidate.weights.other_numeric, 12)
  assert.equal(candidate.templates.sms, "demo-v5")
  assert.equal(candidate.high, 70)
  assert.deepEqual(candidate.weights.future_factor, raw.weights.future_factor)
  assert.deepEqual(
    candidate.templates.future_channel,
    raw.templates.future_channel,
  )
  assert.deepEqual(candidate.future_policy, raw.future_policy)
  assert.deepEqual(
    candidate.allocation_weights.custom,
    raw.allocation_weights.custom,
  )
  assert.equal(candidate.maxima.custom, raw.maxima.custom)
})
