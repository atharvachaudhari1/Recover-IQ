export const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const encoder = new TextEncoder()
const hex = (value) =>
  [...new Uint8Array(value)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")
export const digest = async (bytes) =>
  hex(await crypto.subtle.digest("SHA-256", bytes))
export const equalSecret = async (a, b) => {
  if (!a || !b) return false
  const [x, y] = await Promise.all([
    digest(encoder.encode(a)),
    digest(encoder.encode(b)),
  ])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i)
  return diff === 0
}

export async function verifyHmac(bytes, secret, proof) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(proof ?? "")) return false
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  )
  const sig = Uint8Array.from(proof.match(/../g), (part) => parseInt(part, 16))
  return crypto.subtle.verify("HMAC", key, sig, bytes)
}

export async function readBody(request, limit) {
  if (!request.body || Number(request.headers.get("content-length")) > limit)
    throw new HttpError(413, "Invalid body size")
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) throw new HttpError(413, "Invalid body size")
      chunks.push(value)
    }
  } finally {
    if (size > limit) await reader.cancel()
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export function parse(bytes) {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
  } catch {
    throw new HttpError(400, "Invalid JSON")
  }
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...headers,
    },
  })
}

export function database(env, request = fetch) {
  const root = env("SUPABASE_URL")
  const key = env("SUPABASE_SERVICE_ROLE_KEY")
  if (!root || !key)
    throw new HttpError(503, "Backend configuration unavailable")
  return {
    async rpc(name, body) {
      const response = await request(root + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw new HttpError(503, "Database action unavailable")
      return response.status === 204 ? null : response.json()
    },
    async subject(authorization) {
      if (!authorization?.startsWith("Bearer "))
        throw new HttpError(401, "Sign in required")
      const response = await request(root + "/auth/v1/user", {
        headers: { apikey: key, Authorization: authorization },
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) throw new HttpError(401, "Sign in required")
      const { id } = await response.json()
      if (!uuid.test(id ?? "")) throw new HttpError(401, "Sign in required")
      return id
    },
  }
}
