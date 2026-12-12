import Dexie, { type Table } from "dexie"
import type { Membership } from "@/components/Load"
import { workspaceClient } from "@/services/workspace"
import type { Database } from "@/types/database"

export type FieldLease = {
  id: string
  case_id: string
  issued_at: string
  expires_at: string
  case_version: number
}
type ActivityArgs =
  Database["public"]["Functions"]["submit_field_activity"]["Args"]
type Draft = { kind: "draft"; action: ActivityArgs; outcome: string }
type Snapshot = { kind: "case"; lease: FieldLease; dpd: number }
type Content = Draft | Snapshot
type Envelope = {
  id: string
  scope: string
  expires: number
  iv: Uint8Array<ArrayBuffer>
  ciphertext: ArrayBuffer
}

class FieldStore extends Dexie {
  packets!: Table<Envelope, string>
  constructor() {
    super("recover-iq-field")
    this.version(1).stores({ packets: "id,scope,expires" })
  }
}

const store = new FieldStore()
const contextKey = "riq.field.context"
const now = () => Date.now()
const replays = new Map<string, Promise<void>>()
export const fieldChange = "riq-field-change"
function partition(member: Membership) {
  const slotKey = contextKey + ".slot"
  let slot = sessionStorage.getItem(slotKey)
  if (!slot) {
    slot = crypto.randomUUID()
    sessionStorage.setItem(slotKey, slot)
  }
  return member.id + ":" + slot
}

export function cachedAgent(): Membership | undefined {
  try {
    const member = JSON.parse(sessionStorage.getItem(contextKey) ?? "null")
    if (
      member?.role === "agent" &&
      typeof member.id === "string" &&
      typeof member.org_id === "string"
    )
      return member
  } catch {
    /* Browser storage can be disabled. */
  }
}

export function setCachedAgent(member: Membership) {
  sessionStorage.setItem(contextKey, JSON.stringify(member))
}

async function secret(scope: string, create: boolean) {
  const label = contextKey + "." + scope
  const existing = sessionStorage.getItem(label)
  if (existing)
    return crypto.subtle.importKey(
      "raw",
      Uint8Array.from(atob(existing), (byte) => byte.charCodeAt(0)),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    )
  if (!create) return null
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  sessionStorage.setItem(label, btoa(String.fromCharCode(...bytes)))
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ])
}

const aad = (scope: string, id: string, expires: number) =>
  new TextEncoder().encode(JSON.stringify(["riq-field-v1", scope, id, expires]))

async function put(scope: string, id: string, expires: number, value: Content) {
  const key = await secret(scope, true)
  if (!key || expires <= now())
    throw new Error("This offline lease has expired.")
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad(scope, id, expires) },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  )
  await store.packets.put({ scope, id, expires, iv, ciphertext })
  window.dispatchEvent(new Event(fieldChange))
}

async function read(scope: string) {
  await store.packets.where("expires").belowOrEqual(now()).delete()
  const key = await secret(scope, false)
  if (!key) return []
  const packets = await store.packets.where("scope").equals(scope).toArray()
  const values: { packet: Envelope; value: Content }[] = []
  for (const packet of packets) {
    try {
      const plaintext = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: packet.iv,
          additionalData: aad(scope, packet.id, packet.expires),
        },
        key,
        packet.ciphertext,
      )
      const value: Content = JSON.parse(new TextDecoder().decode(plaintext))
      values.push({ packet, value })
    } catch {
      await store.packets.delete(packet.id)
    }
  }
  return values
}

export async function rememberCase(
  member: Membership,
  lease: FieldLease,
  dpd: number,
) {
  setCachedAgent(member)
  const scope = partition(member)
  await put(
    scope,
    `${scope}:case:${lease.case_id}`,
    Date.parse(lease.expires_at),
    { kind: "case", lease, dpd },
  )
}

export async function fieldData(member: Membership) {
  const values = (await read(partition(member))).map((item) => item.value)
  return {
    cases: values.filter((value): value is Snapshot => value.kind === "case"),
    drafts: values.filter((value): value is Draft => value.kind === "draft"),
  }
}

export async function queueField(
  member: Membership,
  lease: FieldLease,
  action: ActivityArgs,
) {
  if (lease.case_id !== action.p_case || lease.id !== action.p_lease)
    throw new Error("The draft does not match the selected case.")
  const scope = partition(member)
  await put(
    scope,
    `${scope}:draft:${action.p_operation}`,
    Date.parse(lease.expires_at),
    { kind: "draft", action, outcome: "pending" },
  )
}

export async function forgetField(member?: Membership) {
  if (!member) {
    sessionStorage.removeItem(contextKey)
    return
  }
  if (cachedAgent()?.id === member.id) sessionStorage.removeItem(contextKey)
  const scope = partition(member)
  sessionStorage.removeItem(contextKey + "." + scope)
  await store.packets.where("scope").equals(scope).delete()
}

export async function discardDraft(member: Membership, operation: string) {
  await store.packets.delete(`${partition(member)}:draft:${operation}`)
  window.dispatchEvent(new Event(fieldChange))
}

export function replayField(member: Membership) {
  if (!navigator.onLine || member.role !== "agent") return Promise.resolve()
  const scope = partition(member)
  const current = replays.get(scope)
  if (current) return current
  const replay = (async () => {
    const packets = await read(scope)
    const ids = [
      ...new Set(
        packets.map(({ value }) =>
          value.kind === "case" ? value.lease.case_id : value.action.p_case,
        ),
      ),
    ]
    const authorized = new Map<string, number>()
    for (let i = 0; i < ids.length; i += 50) {
      const { data, error } = await workspaceClient()
        .from("cases")
        .select("id,version")
        .eq("org_id", member.org_id)
        .in("id", ids.slice(i, i + 50))
      if (error) throw error
      data.forEach((row) => authorized.set(row.id, row.version))
    }
    if (cachedAgent()?.id !== member.id) return
    const revoked = packets.filter(({ value }) =>
      value.kind === "case"
        ? authorized.get(value.lease.case_id) !== value.lease.case_version
        : !authorized.has(value.action.p_case),
    )
    if (revoked.length) {
      await store.packets.bulkDelete(revoked.map(({ packet }) => packet.id))
      window.dispatchEvent(new Event(fieldChange))
    }
    const drafts = packets.filter(
      ({ value }) =>
        value.kind === "draft" && authorized.has(value.action.p_case),
    )
    for (const { packet, value } of drafts) {
      if (value.kind !== "draft" || value.outcome !== "pending") continue
      if (packet.expires <= now() || cachedAgent()?.id !== member.id) break
      const { data, error } = await workspaceClient().rpc(
        "submit_field_activity",
        value.action,
      )
      if (error) throw error
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        typeof data.outcome !== "string"
      )
        throw new Error("The server returned an invalid field receipt.")
      if (cachedAgent()?.id !== member.id) break
      if (data.outcome === "permission_denied") {
        await store.packets.delete(packet.id)
        await store.packets.delete(`${scope}:case:${value.action.p_case}`)
        window.dispatchEvent(new Event(fieldChange))
        continue
      }
      // Status is useful after delivery. Accepted and expired evidence no longer needs a copy.
      const action = ["accepted", "expired_lease"].includes(data.outcome)
        ? {
            ...value.action,
            p_words: "",
            p_latitude: undefined,
            p_longitude: undefined,
            p_accuracy: undefined,
          }
        : value.action
      await put(scope, packet.id, packet.expires, {
        kind: "draft",
        action,
        outcome: data.outcome,
      })
    }
  })().finally(() => {
    replays.delete(scope)
  })
  replays.set(scope, replay)
  return replay
}
