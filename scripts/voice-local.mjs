import { createServer } from "node:http"
import { execFile } from "node:child_process"
import { mkdtemp, rmdir, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { promisify } from "node:util"
import { createClient } from "@supabase/supabase-js"
import { options, runtime } from "./local-demo.mjs"

const python = process.env.RECOVER_IQ_VOICE_PYTHON || "python"
const model = process.env.RECOVER_IQ_MODEL_PATH
if (!model)
  throw new Error(
    "Set RECOVER_IQ_MODEL_PATH to the downloaded local model directory.",
  )
const config = runtime()
const execute = promisify(execFile)
const permitted = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://127.0.0.1:47624",
])
let active = false
createServer(async (req, res) => {
  function answer(status, value) {
    res
      .writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(value))
  }
  const origin = req.headers.origin
  if (origin && !permitted.has(origin))
    return answer(403, { error: "Local origin denied." })
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin)
    res.setHeader("Access-Control-Allow-Headers", "authorization,content-type")
    res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS")
    res.setHeader("Vary", "Origin")
  }
  if (req.method === "OPTIONS") return res.writeHead(204).end()
  const url = new URL(req.url, "http://localhost")
  const target = url.searchParams.get("case")
  const language = url.searchParams.get("language")
  const bearer = req.headers.authorization
  if (
    req.method !== "POST" ||
    url.pathname !== "/transcribe" ||
    !/^[a-f0-9-]{36}$/.test(target ?? "") ||
    !["auto", "en", "hi", "mr"].includes(language) ||
    !bearer?.startsWith("Bearer ")
  )
    return answer(400, { error: "Invalid transcription request." })
  const mime = String(req.headers["content-type"] ?? "")
  if (!/^(audio\/|video\/webm)/.test(mime))
    return answer(415, { error: "Choose an audio recording." })
  if (active)
    return answer(429, { error: "The local transcription worker is busy." })
  if (Number(req.headers["content-length"]) > 5_000_000)
    return answer(413, { error: "Choose audio below 5 MB." })
  active = true
  let path
  try {
    const client = createClient(config.url, config.key, {
      ...options,
      global: { headers: { Authorization: bearer } },
    })
    const user = await client.auth.getUser(bearer.slice(7))
    if (user.error || !user.data.user)
      return answer(401, { error: "Sign in to transcribe." })
    const scoped = await client
      .from("ranked_cases")
      .select("id,org_id")
      .eq("id", target)
      .maybeSingle()
    if (scoped.error || !scoped.data)
      return answer(403, { error: "Case access denied." })
    const membership = await client
      .from("memberships")
      .select("id")
      .eq("org_id", scoped.data.org_id)
      .eq("user_id", user.data.user.id)
      .eq("role", "agent")
      .eq("active", true)
      .maybeSingle()
    if (membership.error || !membership.data)
      return answer(403, { error: "Agent access required." })
    const chunks = []
    let size = 0
    for await (const part of req) {
      size += part.length
      if (size > 5_000_000)
        return answer(413, { error: "Choose audio below 5 MB." })
      chunks.push(part)
    }
    path = await mkdtemp(join(tmpdir(), "riq-audio-"))
    const file = join(path, "recording.audio")
    await writeFile(file, Buffer.concat(chunks))
    const { stdout } = await execute(
      python,
      [
        resolve("scripts/transcribe-local.py"),
        "--model",
        resolve(model),
        "--audio",
        file,
        "--language",
        language,
      ],
      { timeout: 120000, maxBuffer: 65536, windowsHide: true },
    )
    const result = JSON.parse(stdout)
    const current = await client
      .from("ranked_cases")
      .select("id")
      .eq("id", target)
      .maybeSingle()
    if (current.error || !current.data)
      return answer(403, { error: "Case access changed during transcription." })
    if (result.script_matches === false)
      return answer(422, {
        error:
          "The draft did not match the selected writing system. Type the original words or try a clearer recording.",
      })
    return answer(200, result)
  } catch {
    return answer(422, {
      error:
        "The local model could not decode this recording. Typed capture is available.",
    })
  } finally {
    try {
      if (path) {
        // Delete only the uploaded file and its private temporary directory.
        await rm(join(path, "recording.audio"), { force: true })
        await rmdir(path)
      }
    } finally {
      active = false
    }
  }
}).listen(47732, "127.0.0.1", () =>
  console.log("Local transcription is listening on 127.0.0.1:47732."),
)
