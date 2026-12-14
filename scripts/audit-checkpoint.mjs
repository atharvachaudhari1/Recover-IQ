import { generateKeyPairSync, sign, verify } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { db, runtime } from "./local-demo.mjs"

const uuid = /^[a-f0-9-]{36}$/i
const hash = /^[a-f0-9]{64}$/
const domain = "recover-iq-checkpoint-v1"
const payload = (manifest) =>
  Buffer.from(
    JSON.stringify([
      domain,
      manifest.org,
      manifest.sequence,
      manifest.hash,
      manifest.at,
    ]),
    "utf8",
  )
export function sealCheckpoint(org, privateKey) {
  if (!uuid.test(org)) throw Error("Use an organization UUID.")
  const snapshot = JSON.parse(
    db(`select jsonb_build_object('org','${org}','sequence',coalesce(h.seq,0)::text,
    'hash',coalesce(h.hash,repeat('0',64)),'at',clock_timestamp(),'chain',riq_private.verify_chain('${org}'))
    from public.organizations o left join public.audit_heads h on h.org_id=o.id where o.id='${org}'`),
  )
  if (!snapshot.chain.valid) throw Error("The local chain failed verification.")
  const { chain, ...manifest } = snapshot
  return signManifest(manifest, privateKey)
}

function signManifest(manifest, privateKey) {
  return {
    manifest,
    signature: sign(null, payload(manifest), privateKey).toString("base64url"),
  }
}

export async function sealHostedCheckpoint(project, privateKey) {
  const token = process.env.RIQ_WORKER_SECRET
  if (!/^[a-z0-9]{20}$/.test(project) || !token || token.length < 32) {
    throw Error(
      "Provide a synthetic project reference and the private worker token.",
    )
  }
  const response = await fetch(
    "https://" +
      project +
      ".supabase.co/functions/v1/delivery-worker/checkpoint",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
      headers: { Authorization: "Bearer " + token },
    },
  )
  if (!response.ok) throw Error("The hosted checkpoint is unavailable.")
  const {
    organization: org,
    sequence,
    hash: chainHash,
    verified,
    at,
  } = (await response.json()) ?? {}
  if (
    verified !== true ||
    !uuid.test(org ?? "") ||
    typeof sequence !== "string" ||
    !/^[0-9]{1,18}$/.test(sequence) ||
    !hash.test(chainHash ?? "") ||
    !Number.isFinite(Date.parse(at))
  ) {
    throw Error("The hosted chain failed verification.")
  }
  return signManifest({ org, sequence, hash: chainHash, at }, privateKey)
}
export function checkCheckpoint(bundle, publicKey) {
  const m = bundle?.manifest
  if (
    !m ||
    !uuid.test(m.org) ||
    typeof m.sequence !== "string" ||
    !/^[0-9]{1,18}$/.test(m.sequence) ||
    !hash.test(m.hash) ||
    Number.isNaN(Date.parse(m.at)) ||
    typeof bundle.signature !== "string" ||
    !verify(
      null,
      payload(m),
      publicKey,
      Buffer.from(bundle.signature, "base64url"),
    )
  )
    return { signature_valid: false, prefix_matches: false }
  const status = JSON.parse(
    db(`select jsonb_build_object('chain',riq_private.verify_chain('${m.org}'),'prefix_matches',
    case when ${m.sequence}=0 then '${m.hash}'=repeat('0',64) else exists(
      select from public.audit_events where org_id='${m.org}' and seq=${m.sequence} and hash='${m.hash}') end)`),
  )
  return {
    signature_valid: true,
    prefix_matches: status.prefix_matches,
    local_chain_valid: status.chain.valid,
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [command, one, two, three] = process.argv.slice(2)
  if (command === "keygen" && one && two) {
    const keys = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    })
    writeFileSync(one, keys.privateKey, { flag: "wx", mode: 0o600 })
    writeFileSync(two, keys.publicKey, { flag: "wx" })
  } else if (command === "export" && one && two && three) {
    runtime()
    writeFileSync(
      three,
      JSON.stringify(sealCheckpoint(one, readFileSync(two)), null, 2) + "\n",
      { flag: "wx" },
    )
    console.log("Signed checkpoint exported.")
  } else if (command === "export-hosted" && one && two && three) {
    const bundle = await sealHostedCheckpoint(one, readFileSync(two))
    writeFileSync(three, JSON.stringify(bundle, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    })
    console.log("Signed hosted checkpoint exported.")
  } else if (command === "verify" && one && two) {
    runtime()
    const result = checkCheckpoint(
      JSON.parse(readFileSync(one, "utf8")),
      readFileSync(two),
    )
    console.log(JSON.stringify(result))
    if (
      !result.signature_valid ||
      !result.prefix_matches ||
      !result.local_chain_valid
    )
      process.exitCode = 1
  } else {
    console.error(
      "Use keygen PRIVATE PUBLIC, export ORGANIZATION PRIVATE MANIFEST, export-hosted PROJECT PRIVATE MANIFEST, or verify MANIFEST PUBLIC.",
    )
    process.exitCode = 2
  }
}
