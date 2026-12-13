import type { Json } from "@/types/database"

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const inrPlainFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function jsonObject(
  value: Json | undefined,
): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : {}
}

export function jsonRecords(value: Json | undefined) {
  return Array.isArray(value) ? value.map(jsonObject) : []
}

/**
 * Formats an integer or decimal string in paise (minor units) to exact INR currency.
 * Preserves BigInt precision so large portfolio totals never lose paise.
 */
export function formatINR(minor: Json | bigint | undefined): string {
  if (typeof minor === "bigint") {
    return formatBigIntINR(minor)
  }
  if (typeof minor === "number" && Number.isFinite(minor)) {
    if (!Number.isInteger(minor)) return inrFormatter.format(minor / 100)
    if (!Number.isSafeInteger(minor)) return "Unavailable"
    return formatBigIntINR(BigInt(minor))
  }
  if (typeof minor === "string" && /^-?\d+$/.test(minor.trim())) {
    return formatBigIntINR(BigInt(minor.trim()))
  }
  return "Unavailable"
}

function formatBigIntINR(amount: bigint): string {
  const whole = amount / 100n
  const remainder = amount % 100n
  const fraction = (remainder < 0n ? -remainder : remainder)
    .toString()
    .padStart(2, "0")
  const signedWhole = whole === 0n && amount < 0n ? -0 : whole
  return inrFormatter
    .formatToParts(signedWhole)
    .map((part) => (part.type === "fraction" ? fraction : part.value))
    .join("")
}

/**
 * Formats minor units to a plain Indian-grouped number string without currency symbol,
 * e.g. 281300 -> "2,813.00" or for editable input "2813.00".
 */
export function minorToRupeeString(
  minor: number | bigint | string | null | undefined,
  grouped = false,
): string {
  if (minor === null || minor === undefined) return "0.00"
  let big: bigint
  if (typeof minor === "bigint") big = minor
  else if (typeof minor === "number") {
    if (!Number.isFinite(minor)) return "0.00"
    big = BigInt(Math.round(minor))
  } else if (/^-?\d+$/.test(minor.trim())) {
    big = BigInt(minor.trim())
  } else {
    return "0.00"
  }
  const neg = big < 0n
  const abs = neg ? -big : big
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, "0")
  if (!grouped) return `${neg ? "-" : ""}${whole}.${frac}`
  const wholeNumber = Number(whole)
  if (Number.isSafeInteger(wholeNumber)) {
    return inrPlainFormatter
      .formatToParts(neg ? -wholeNumber : wholeNumber)
      .map((part) => (part.type === "fraction" ? frac : part.value))
      .join("")
  }
  return `${neg ? "-" : ""}${whole}.${frac}`
}

/**
 * Exact string-based Rupee to Paise conversion (zero floating point inaccuracy).
 * Accepts values like "2813", "2813.5", "2813.50", or "2,813.50".
 * Returns integer paise (or null if invalid / out of bounds).
 */
export function paiseFromRupees(raw: string, minimum = 1): number | null {
  const paise = parsePaise(raw)
  if (
    paise === null ||
    paise < BigInt(minimum) ||
    paise > BigInt(Number.MAX_SAFE_INTEGER)
  )
    return null
  return Number(paise)
}

export function paiseStringFromRupees(raw: string): string | null {
  const paise = parsePaise(raw)
  return paise !== null && paise > 0n ? paise.toString() : null
}

function parsePaise(raw: string): bigint | null {
  const value = raw.trim().replace(/^₹\s*/, "")
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(
      value,
    )
  )
    return null
  const [rupees, paise = ""] = value.replaceAll(",", "").split(".")
  return BigInt(rupees + paise.padEnd(2, "0"))
}

/**
 * Builds deterministic collision-safe readable references from a list of UUIDs.
 * Starts with 6 hex characters (e.g. CASE-992ACF) and expands length for colliding prefixes.
 */
export function buildReadableRefs(
  ids: string[],
  prefix = "CASE",
): Map<string, string> {
  const unique = [...new Set(ids.filter(Boolean))]
  const result = new Map<string, string>()
  const lengths = [6, 8, 10, 12, 32]

  let remaining = unique
  for (const len of lengths) {
    if (!remaining.length) break
    const buckets = new Map<string, string[]>()
    for (const id of remaining) {
      const hex = id.replaceAll("-", "").toUpperCase().slice(0, len)
      const list = buckets.get(hex) ?? []
      list.push(id)
      buckets.set(hex, list)
    }
    const nextRemaining: string[] = []
    for (const [hex, group] of buckets) {
      if (group.length === 1 || len === 32) {
        for (const id of group) result.set(id, `${prefix}-${hex}`)
      } else {
        nextRemaining.push(...group)
      }
    }
    remaining = nextRemaining
  }
  return result
}

export function formatShortRef(
  id: string | null | undefined,
  prefix = "CASE",
): string {
  if (!id) return "Unavailable"
  const hex = id.replaceAll("-", "").toUpperCase().slice(0, 6)
  return `${prefix}-${hex}`
}

const ENUM_LABELS: Record<string, string> = {
  // Lanes & Risk
  field: "Field Agent",
  digital: "Digital Self-Cure",
  manager_review: "Manager Review",
  high: "High Priority",
  medium: "Medium Priority",
  low: "Low Priority",

  // Default classification
  either_threshold_met: "Default flagged (EMI count or amount rule met)",
  both_threshold_met: "Default flagged (EMI count & amount rules met)",
  count_threshold_met: "Default flagged (missed EMI count met)",
  amount_threshold_met: "Default flagged (overdue amount met)",
  either_below_threshold: "Below default threshold",
  both_below_threshold: "Below default threshold",
  count_below_threshold: "Below default threshold",
  amount_below_threshold: "Below default threshold",
  either_insufficient_evidence: "Awaiting EMI evidence",
  both_insufficient_evidence: "Awaiting EMI evidence",
  count_insufficient_evidence: "Awaiting EMI evidence",
  amount_insufficient_evidence: "Awaiting EMI evidence",

  // Scoring factors
  dpd: "Days Past Due (DPD)",
  missed_emi_count: "Missed EMI Count",
  eligible_overdue_minor: "Overdue Balance",
  repayment_gap: "Unpaid Balance Ratio",
  failed_promises: "Broken Promises",
  verified_behavior: "Verified Behaviour Signal",
  available: "Verified input",
  missing_or_stale: "Unavailable or stale (>30d) — neutral",

  // Allocation reasons
  proximity_factor: "Geographic Proximity",
  fit_factor: "DPD Range Fit",
  performance_factor: "Verified Performance",
  capacity_factor: "Available Capacity",
  assigned: "Assigned",
  reassigned: "Reassigned",
  no_eligible_agent: "No eligible agent available",

  // Firewall & Delivery
  ALLOW: "Allowed",
  DENY: "Blocked",
  REVIEW: "Needs Review",
  capacity_reserved: "Contact capacity reserved",
  template_or_purpose_denied: "Template or purpose denied by policy",
  quiet_hours: "Blocked — outside permitted contact hours",
  channel_cap_reached: "Blocked — channel frequency cap reached",
  global_cap_reached: "Blocked — cross-channel cap reached",
  active_hold: "Blocked — active dispute or support hold",
  missing_consent: "Blocked — no valid contact permission",
  contact_permission_missing: "No valid contact permission",
  outside_contact_window: "Outside the permitted contact window",
  cross_channel_limit: "Cross-channel frequency cap reached",
  channel_limit: "Channel frequency cap reached",
  simulated_only: "Simulated only (no live delivery)",
  pending: "Pending",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Failed",

  // Strategies
  digital_first: "Digital-First Strategy",
  field_first: "Field-First Strategy",
  rules_based: "Rules-Based Hybrid",

  // Hardship & Mood & Disputes
  income_timing: "Income Timing Mismatch",
  income_loss: "Income Loss / Reduced Earnings",
  unexpected_expense: "Unexpected Medical or Family Expense",
  other: "Other Circumstances",
  pending_review: "Pending Manager Review",
  approved: "Approved",
  declined: "Declined",
  request_date_discussion: "Schedule Repayment Date Discussion",
  temporary_pause_review: "Temporary Contact Pause & Restructuring Review",
  partial_plan_review: "Staggered Partial Payment Plan Review",
  manual_review: "Manual Case Manager Review",
  balance: "Balance Discrepancy",
  identity: "Account Ownership",
  servicing: "Servicing / Conduct",
  open: "Open",
  resolved: "Resolved",
  source_reviewed: "Source Records Verified",
  corrected_externally: "Corrected in Source System",
  duplicate: "Duplicate Record",
  broken_promise: "Broken Repayment Promise",
  no_agent: "No Eligible Agent",
  dispute: "Borrower Dispute",
  payment_mismatch: "Payment Reconciliation",

  // Promises
  active: "Active",
  partial: "Partially Paid",
  fulfilled: "Fulfilled",
  broken: "Broken",

  // Sync
  accepted: "Accepted by server",
  stale_case: "Case changed on server",
  expired_lease: "Offline lease expired",
  permission_denied: "Assignment revoked / denied",
  invalid_observed_time: "Invalid capture timestamp",

  // Policy & Intake
  proposed: "Pending Peer Approval",
  superseded: "Superseded",
  expired: "Expired",
  created: "Created",
  updated: "Updated",
  duplicate_noop: "Duplicate (retained existing case)",
  stale_version: "Stale source version (skipped)",
  invalid_fields: "Invalid fields",

  // Languages
  en: "English",
  hi: "हिन्दी (Hindi)",
  mr: "मराठी (Marathi)",
}

export function formatLabel(value: Json | string | null | undefined): string {
  if (value === null || value === undefined || value === "")
    return "Unavailable"
  const raw = String(value)
  if (ENUM_LABELS[raw]) return ENUM_LABELS[raw]
  return raw.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Unavailable"
  const date = new Date(iso)
  if (Number.isNaN(date.valueOf())) return iso
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function formatMinutesAsTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)))
  if (clamped === 1440) return "24:00"
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

export function timeStringToMinutes(timeStr: string): number {
  if (timeStr === "24:00") return 1440
  const [h, m] = timeStr.split(":").map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return Math.max(0, Math.min(1440, h * 60 + m))
}
