import type { Json } from "@/types/database"
import { jsonObject } from "./format"

export interface StructuredPolicy {
  weights: Record<string, number>
  maxima: Record<string, number>
  neutral: number
  medium: number
  high: number
  default_mode: "either" | "both" | "count" | "amount"
  default_count: number
  default_amount: number
  evidence_days: number
  timezone: string
  start_minute: number
  end_minute: number
  window_minutes: number
  channel_cap: number
  global_cap: number
  reservation_minutes: number
  templates: Record<string, string>
  allocation_weights: Record<string, number>
  performance_prior: number
  extraFields: Record<string, Json | undefined>
}

function num(val: Json | undefined, fallback: number): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback
}

function numMap(
  val: Json | undefined,
  defaults: Record<string, number>,
): Record<string, number> {
  const obj = jsonObject(val)
  const out: Record<string, number> = { ...defaults }
  for (const k of Object.keys(defaults)) {
    const v = obj[k]
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v
  }
  return out
}

function strMap(
  val: Json | undefined,
  defaults: Record<string, string>,
): Record<string, string> {
  const obj = jsonObject(val)
  const out: Record<string, string> = { ...defaults }
  for (const k of Object.keys(defaults)) {
    const v = obj[k]
    if (typeof v === "string") out[k] = v
  }
  return out
}

export function parsePolicyConfig(raw: Json | undefined): StructuredPolicy {
  const obj = jsonObject(raw)
  const mode = obj.default_mode
  return {
    weights: numMap(obj.weights, {
      dpd: 60,
      missed_emi_count: 15,
      eligible_overdue_minor: 10,
      repayment_gap: 5,
      failed_promises: 5,
      verified_behavior: 5,
    }),
    maxima: numMap(obj.maxima, {
      dpd: 90,
      missed_emi_count: 4,
      eligible_overdue_minor: 250000,
      repayment_gap: 1,
      failed_promises: 3,
      verified_behavior: 1,
    }),
    neutral: num(obj.neutral, 0.5),
    medium: num(obj.medium, 40),
    high: num(obj.high, 65),
    default_mode:
      mode === "either" ||
      mode === "both" ||
      mode === "count" ||
      mode === "amount"
        ? mode
        : "either",
    default_count: num(obj.default_count, 3),
    default_amount: num(obj.default_amount, 150000),
    evidence_days: num(obj.evidence_days, 30),
    timezone: typeof obj.timezone === "string" ? obj.timezone : "Asia/Kolkata",
    start_minute: num(obj.start_minute, 0),
    end_minute: num(obj.end_minute, 1440),
    window_minutes: num(obj.window_minutes, 60),
    channel_cap: num(obj.channel_cap, 1),
    global_cap: num(obj.global_cap, 2),
    reservation_minutes: num(obj.reservation_minutes, 10),
    templates: strMap(obj.templates, {
      sms: "demo-v1",
      whatsapp: "demo-v1",
      email: "demo-v1",
      call: "demo-v1",
      visit: "demo-v1",
    }),
    allocation_weights: numMap(obj.allocation_weights, {
      proximity: 20,
      fit: 25,
      performance: 15,
      capacity: 40,
    }),
    performance_prior: num(obj.performance_prior, 10),
    extraFields: obj,
  }
}

/**
 * Carries forward unknown policy fields, including entries in structured maps.
 */
export function serializePolicyConfig(policy: StructuredPolicy): Json {
  const base: Record<string, Json | undefined> = {
    ...policy.extraFields,
    weights: { ...jsonObject(policy.extraFields.weights), ...policy.weights },
    maxima: { ...jsonObject(policy.extraFields.maxima), ...policy.maxima },
    neutral: policy.neutral,
    medium: policy.medium,
    high: policy.high,
    default_mode: policy.default_mode,
    default_count: policy.default_count,
    default_amount: policy.default_amount,
    evidence_days: policy.evidence_days,
    timezone: policy.timezone,
    start_minute: policy.start_minute,
    end_minute: policy.end_minute,
    window_minutes: policy.window_minutes,
    channel_cap: policy.channel_cap,
    global_cap: policy.global_cap,
    reservation_minutes: policy.reservation_minutes,
    templates: {
      ...jsonObject(policy.extraFields.templates),
      ...policy.templates,
    },
    allocation_weights: {
      ...jsonObject(policy.extraFields.allocation_weights),
      ...policy.allocation_weights,
    },
    performance_prior: policy.performance_prior,
  }
  return JSON.parse(JSON.stringify(base)) as Json
}
