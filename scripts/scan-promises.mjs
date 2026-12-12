import { db, runtime } from "./local-demo.mjs"

runtime()
const candidates = db(
  "select id from public.promises where state in ('active','partial') and due_at<now() order by due_at,id limit 100",
)
for (const item of candidates.split(/\r?\n/).filter(Boolean)) {
  if (!/^[a-f0-9-]{36}$/.test(item)) throw new Error("Invalid promise ID.")
  console.log(item, db(`select riq_private.escalate_promise('${item}')`))
}
if (!candidates) console.log("No promises due for local escalation.")
