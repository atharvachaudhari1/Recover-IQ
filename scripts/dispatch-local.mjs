import { db, runtime } from "./local-demo.mjs"

runtime()
const jobs = db(
  "select id from public.outbox_jobs where state='pending' order by created_at,id limit 100",
)
for (const job of jobs.split(/\r?\n/).filter(Boolean)) {
  if (!/^[a-f0-9-]{36}$/.test(job)) throw new Error("Invalid local outbox ID")
  console.log(job, db(`select riq_private.simulate_dispatch('${job}');`))
}
if (!jobs) console.log("No pending simulation jobs.")
