import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { db, id, login, runtime } from "./local-demo.mjs"

const fixtures = process.argv[2]
const fallbackFixture = process.argv[3]
if (!fixtures)
  throw Error(
    "Pass the directory containing hi.wav and mr.wav. Optionally pass a Marathi clip known to trigger the typed fallback.",
  )
const config = runtime()
const agent = await login(config, "cedar", "agent")
const borrower = await login(config, "cedar", "borrower")
const token = async (client) =>
  (await client.auth.getSession()).data.session.access_token
function findCase(tenant) {
  return db(`select c.id from cases c join loan_accounts a on a.id=c.account_id
    where a.org_id='${id(tenant)}' and a.account_ref='A001'`)
}
const target = findCase("cedar")
const bearer = await token(agent)
const deny = await fetch(
  `http://127.0.0.1:47732/transcribe?case=${target}&language=hi`,
  {
    method: "POST",
    headers: {
      "Content-Type": "audio/wav",
      Authorization: "Bearer " + (await token(borrower)),
    },
    body: readFileSync(join(fixtures, "hi.wav")),
    signal: AbortSignal.timeout(5000),
  },
)
assert.equal(deny.status, 403)
const foreign = await fetch(
  `http://127.0.0.1:47732/transcribe?case=${findCase("lotus")}&language=hi`,
  {
    method: "POST",
    headers: { "Content-Type": "audio/wav", Authorization: "Bearer " + bearer },
    body: readFileSync(join(fixtures, "hi.wav")),
    signal: AbortSignal.timeout(5000),
  },
)
assert.equal(foreign.status, 403)
for (const lang of ["hi", "mr"]) {
  const response = await fetch(
    `http://127.0.0.1:47732/transcribe?case=${target}&language=${lang}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        Authorization: "Bearer " + bearer,
      },
      body: readFileSync(join(fixtures, lang + ".wav")),
      signal: AbortSignal.timeout(125000),
    },
  )
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.needs_review, true)
  assert.equal(result.language, lang)
  assert.equal(result.mode, "local_faster_whisper")
  assert.match(result.text, /[\u0900-\u097f]/)
  console.log(
    lang +
      ": local recording decoded and returned a Devanagari draft for review.",
  )
}
console.log("Borrower and foreign tenant transcription requests were denied.")
if (fallbackFixture) {
  const response = await fetch(
    `http://127.0.0.1:47732/transcribe?case=${target}&language=mr`,
    {
      method: "POST",
      headers: {
        "Content-Type": "audio/wav",
        Authorization: "Bearer " + bearer,
      },
      body: readFileSync(fallbackFixture),
      signal: AbortSignal.timeout(125000),
    },
  )
  assert.equal(response.status, 422)
  assert.match(
    (await response.json()).error,
    /did not match the selected writing system/,
  )
  console.log(
    "A wrong-script Marathi draft was rejected with the typed fallback.",
  )
}
