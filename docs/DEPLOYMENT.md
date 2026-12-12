# Deploy the synthetic demo in Phase 10

Phase 9 prepared deployment files and verified local behavior. Hosted deployment requires owner authorization and a dedicated free project containing synthetic fixtures exclusively.

## Modes

| Mode | Vite workspace | Edge environment | Payment, contact and speech |
| --- | --- | --- | --- |
| Local development | `local` and loopback Supabase. Development mode selects this by default. | Docker-backed local CLI and scripts. | Signed local payments, simulated dispatch, optional local Faster-Whisper, and typed notes. |
| Hosted synthetic | `hosted_synthetic` and a managed HTTPS Supabase project. | `hosted_synthetic`, explicit enrolled tenant and worker token. | Signed hosted simulation, configured local adapters, and typed multilingual notes. |
| External sandbox | `external_sandbox` and a managed HTTPS Supabase project. | `external_sandbox`, allowlisted app origin, enrolled fixture and explicitly configured test credentials. | Razorpay Test Mode and Meta test-number adapter where enabled. SMS and email are simulated or disabled. Typed notes remain available. |

Use a clean case or a fresh project when switching a cohort to the external sandbox. Gateway activity and local simulated settlement cannot be combined on the same case. The supported hosted workspace is a dedicated demo project. The frontend environment is public and contains only `VITE_RIQ_MODE`, `VITE_SUPABASE_URL`, and the publishable key in `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Owner sequence

1. Verify GitHub branch and commit against the audit. When ready for Phase 10, use that revision in a clean checkout. On the Supabase Free plan create a dedicated project, disable public signup and all unused auth providers, enable database SSL enforcement, and download the database CA. Supply the project ref, DB/session-pooler hostname, DB password, server service-role key, management authorization and browser publishable key privately. Restrict hosted access to demo reviewers with issued accounts.
2. Run `npm ci` and `npx supabase login` on the operator machine. Run `npx supabase link --project-ref PROJECT_REF`, inspect the linked project's migration history with `npx supabase migration list --linked`, and compare `npx supabase db push --dry-run` with the twenty committed migrations. Confirm the project and take the logical backup below. Run `npx supabase db push` against that dedicated project only.
3. Install the free PostgreSQL 17 client tools. In the private provisioning process set `RIQ_CONFIRM_SYNTHETIC_PROJECT` to the exact project ref, `RIQ_DB_HOST` to the direct or session-pooler host, and `RIQ_DB_CA_FILE` to the trusted CA path. Set `RIQ_DB_PASSWORD`, `RIQ_SUPABASE_SERVICE_ROLE_KEY`, and `RIQ_SUPABASE_PUBLISHABLE_KEY` from private storage. Run `node scripts/seed-hosted.mjs PROJECT_REF`. This creates per-user credentials for two synthetic tenants and enrolls their demo retention. The command writes the credential file into an ignored location. Limit its file permissions with your operating system, move it to private operator storage, and clear shell variables after use. The Cedar sandbox UUID is printed separately.
4. Start with `RIQ_MODE=hosted_synthetic`, `RIQ_SANDBOX_ORG_ID` set to Cedar, a generated random worker secret of at least 32 characters, and local or off contact adapters. Store Edge settings in an ignored file based on [the Edge template](../supabase/functions/.env.example). Run `npx supabase secrets set --env-file PRIVATE_ENV_PATH --project-ref PROJECT_REF`, then `npx supabase functions deploy delivery-worker --project-ref PROJECT_REF --no-verify-jwt`. The endpoint validates its own worker token because its Meta callbacks need to accept signed public requests. Deploy `razorpay-test` with the same CLI syntax only when ready for the external sandbox. Set the exact HTTPS application origin before allowing browser checkout. Consult the [Integration runbook](INTEGRATIONS.md) before switching modes.
5. For a personal, non-commercial hackathon demonstration, import the verified revision into a Vercel Hobby project if eligible under its terms. Configure the three public Vite variables for that environment, use the Vite preset and `npm run build`, with `dist` as output. The checked-in configuration preserves static PWA assets and rewrites deep links to the SPA. Set the Auth site URL to the HTTPS app origin and keep redirect allowlists limited to intended origins. Keep previews disabled or limited to approved branches. If Hobby eligibility does not apply, use the local rehearsal or an approved zero-cost static host. [Vercel Hobby terms](https://vercel.com/legal/terms)
6. Execute the hosted smoke checks below and capture synthetic evidence. Confirm external credentials and test recipients separately. Use separate provider test accounts, rotate provisioned passwords after the demonstration, remove unused previews and scheduled jobs, and revoke test tokens.

## Schedule dispatch and escalation

Enable `pg_cron`, `pg_net` and Supabase Vault on the dedicated demo. In the hosted SQL editor, use Vault to create `riq_worker_url` with the full `https://PROJECT_REF.supabase.co/functions/v1/delivery-worker/run` URL and `riq_worker_token` with the worker token. Use the private Vault UI where available. Install one job by name and check run history and HTTP response status. Cron success means that the HTTP request was enqueued. Check the Edge response and queue independently. [Supabase Cron](https://supabase.com/docs/guides/cron) · [Scheduled Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

```sql
select cron.schedule('recover-iq-demo-minute', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'riq_worker_url'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'riq_worker_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 90000);
$job$);
```

Review queue outcomes on the scoped case and monitor request failures separately. Pause with `select cron.unschedule('recover-iq-demo-minute');` before maintenance or credential changes. Case events already trigger scoring. The manual worker `POST /rescore` accepts a scoped `{"case_id":"CASE_UUID"}` when replay is needed. `node scripts/audit-checkpoint.mjs export-hosted PROJECT_REF PRIVATE_KEY MANIFEST` obtains the verified head and signs it on the operator machine. Generate the Ed25519 key pair with the script's `keygen` command. Store manifests separately from the DB and signing key.

## Backup and recovery

Export roles, schema and data separately with the Supabase CLI's [backup and restore workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Use a TLS-verified private connection and store encrypted dumps outside Git with limited access and a documented expiry. Record DB version, migration list and signed checkpoint. App secrets, Vault values, scheduled jobs, Auth configuration and external provider settings need separate recovery records. Verify restoration to a separate disposable project or local stack. Confirm case and ledger counts, applied migrations, audit prefix and RLS before changing any frontend URL. Keep external callbacks and scheduled workers off until restored state is reconciled with the test providers.

## Hosted smoke checks

- Load the landing route, a protected deep link and service-worker assets over HTTPS. Sign in as each role. Check wrong-role and cross-tenant reads and writes using separate sessions.
- Import a unique synthetic CSV. Check case ordering, borrower ownership, agent assignment, manager visit review, scoped report changes and a denied reminder. Check WebSocket and REST refresh behavior after assignment revocation.
- In hosted synthetic mode create a simulation intent. With the operator token in the private terminal, POST `{"intent_id":"INTENT_UUID"}` to `/functions/v1/delivery-worker/simulate-payment`. Observe the receipt and balance, then replay the same intent to confirm one posting.
- Exercise a clock- or feature-controlled offline draft, reconnect, and check exactly one upload and purging after revocation. Rehearse coarse location on an authorized physical device separately.
- Verify the worker is scheduled once, run a local-adapter dispatch, inspect due-promise escalation, verify risk recomputation, and export a signed audit checkpoint.
- Follow the provider checklist in [INTEGRATIONS.md](INTEGRATIONS.md) after the hosted synthetic checks pass. Keep the local demo ready using [DEMO_RUNBOOK.md](DEMO_RUNBOOK.md).

## Zero-cost scope

Phase 9 incurred ₹0 incremental provider or hosting spend. The synthetic hosted mode targets ₹0 within eligible free quotas. One minute-based schedule consumes roughly 44,640 Edge invocations in a 31-day month before retries and provider calls. Budget a small fixture cohort and monitor database size, egress and authentication usage. Supabase currently lists 500 MB database storage, 5 GB egress, 50,000 MAU and 500,000 Edge invocations on Free. Free Edge runtime limits include 256 MB memory and 2 seconds of CPU time per request. Disable the schedule between demos. Confirm current terms and available capacity before enabling any provider. SMS and email never leave the local adapter. [Supabase Free usage](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Edge invocation quota](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations) · [Edge runtime limits](https://supabase.com/docs/guides/functions/limits)

The Python Faster-Whisper worker uses a model and native libraries. A free, operator-controlled local copy on an existing laptop is the tested zero-cost speech option. Hosted modes use typed notes, which avoids sending audio to an unapproved public inference service.
