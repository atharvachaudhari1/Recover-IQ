# Deploy the synthetic demo in Phase 10

Phase 9 prepared deployment files and verified local behavior. Hosted deployment requires owner authorization and a dedicated free project containing synthetic fixtures exclusively.

## Phase 10A cloud database gate

The Phase 2 project candidate is `rjrgjipqgebxoqrilhvw`. Its public Auth health endpoint responded successfully, public account signup was enabled at the preflight check, and PostgREST did not expose `public.organizations` in its schema cache. The delivery worker route returned `NOT_FOUND`.

The project-specific Session pooler passed TLS hostname and certificate verification with Supabase's published CA. The read-only inspection found zero application tables, migrations, Auth users, Storage buckets and objects. An encrypted roles, schema and data backup passed a decryption and checksum round trip. The CLI dry run listed 20 pending migrations, with no role or seed changes. A post-preview inventory confirmed the migration history and application schemas were still absent before owner approval.

The owner confirmed that the project is dedicated to Recover-IQ and on Free. The approved apply installed all 20 migrations. Auth public signup was disabled, the hosted synthetic demo was provisioned, and `delivery-worker` was deployed using Supabase's server-side bundler (`--use-api`). The active `recover-iq-demo-minute` Cron job calls the worker using Vault. The app can be run on the operator machine with `npm run dev:hosted`; the independently configurable Docker profile remains available. Vercel is outside this stage. [Hosted verification results](PROGRESS.md#phase-10a-hosted-backend)

1. From the repository, run `npx --no-install supabase login` and authenticate in the browser. In the project dashboard, confirm the project ref, organization and Free plan. Obtain the PostgreSQL hostname from **Connect → Session pooler**, the existing database password from private storage, and the CA certificate from **Database → Settings → SSL**. If the password is lost, arrange a separate owner-approved reset because existing clients can be affected.
2. Store the password and connection details in the ignored `secrets/supabase-phase10.env`. Restrict access to the file and CA with the operating system. Use `RIQ_DB_HOST` (hostname only), `RIQ_DB_PASSWORD` and `RIQ_DB_CA_FILE` (absolute path). For commands connecting directly with the Supabase CLI, load the same password into `SUPABASE_DB_PASSWORD` in the private child process. The seed script uses `RIQ_DB_PASSWORD` and PostgreSQL 17 client tools. Set `RIQ_PG_CLIENT=docker` to use the PostgreSQL client in the existing local demo container. This client connects to the hosted pooler with `verify-full`. The existing publishable key is already available in the private machine's frontend profile. Obtain the server-side service-role key from **Settings → API Keys → Legacy keys** for seeding, or retrieve it privately through the authenticated CLI. [CLI authentication](https://supabase.com/docs/guides/platform/personal-access-tokens) · [Database connection](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Run the following from the repository. Review all populated application tables, authentication user counts, storage object counts and migration versions. An inaccessible table produces an unknown row state. Confirm any existing objects and data belong to the dedicated synthetic demo before proceeding.

```powershell
$project = 'rjrgjipqgebxoqrilhvw'
npx --no-install supabase db query --remote=$project --read-only --file supabase/verification/cloud-preflight.sql --output-format json
npx --no-install supabase migration list --remote=$project
```

4. Before a write, create a restricted backup outside tracked paths and record checksums for its role, schema and data dumps. Use the TLS-verified direct or session-pooler connection. If Auth or Storage already contains state, include the applicable managed data and inventory settings or separately back up that state before any approved change. Check that the backup is readable and the dump commands succeeded. [Backup and restore workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
5. Run `npx --no-install supabase db push --remote=$project --skip-vault --dry-run`. Report the inspected project ref, existing migration count, expected pending versions, backup result, and identified data or setting conflicts. Wait for explicit owner authorization to apply remote changes. A ready-looking public endpoint does not satisfy this gate.
6. After approval, disable public signup and unused Auth methods for the demo. Reconfirm the target ref and dry-run list before `npx --no-install supabase db push --remote=$project --skip-vault`. The CLI can require an explicit `--yes` for this approved apply. Compare the local and hosted catalog results from `supabase/verification/cloud-catalog.sql` and review any differences. Proceed with hosted seeding and the `delivery-worker` only. Keep all communication adapters simulated or off and configure the worker token in Edge secrets and Vault without putting it in shell arguments or tracked files.
7. From the host machine, put the project URL and publishable key in `.env.hosted.local`, with `VITE_RIQ_MODE=hosted_synthetic`. Use `npm run dev:hosted` for the local frontend with the cloud backend, or `npm run build:hosted` for its production build. Use `npm run dev` and `npm run build:local` with the existing `.env.development.local` for Docker. After provisioning, run `npm run test:hosted:roles -- $project` for distinct Cedar and Lotus sessions and complete the workflow checks below. Demonstrate independence by verifying the hosted profile's API traffic against the HTTPS project origin while Docker is unavailable to that browser.

Vercel and external provider activation require a separate stage.

The hosted seeder writes per-user demo passwords to the ignored `secrets/hosted-users.PROJECT_REF.json`. For independently authenticated verification use `npm run test:hosted:roles -- PROJECT_REF`. With the same private PostgreSQL configuration as the seed, run `npm run test:hosted:workflows -- PROJECT_REF` for workflow checks and `npm run build:hosted` followed by `npm run test:hosted:browser -- PROJECT_REF` for Chromium with the hosted backend. The browser smoke requires the private worker settings file at `secrets/supabase-phase10-worker.env` or a path in `RIQ_WORKER_ENV_FILE`.

For the backup, assign `$backup` to a new directory in restricted encrypted storage. Use the verified target and private process environment from step 2. Run each dump only if the prior command succeeded.

```powershell
npx --no-install supabase db dump --remote=$project --role-only --file "$backup/roles.sql"
npx --no-install supabase db dump --remote=$project --file "$backup/schema.sql"
npx --no-install supabase db dump --remote=$project --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes --file "$backup/data.sql"
Get-FileHash "$backup/roles.sql", "$backup/schema.sql", "$backup/data.sql"
```

## Invite-based account setup

Use the trusted administrator provisioning path for a new synthetic identity. An authorized operator can use Supabase Auth’s server-side `auth.admin.generateLink({ type: "invite", email })` and share the resulting `properties.hashed_token` privately as the invitation code. The operator can assign the approved organization membership and case or branch scope through the existing provisioning process. Public signup stays disabled. [Supabase invite link reference](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)

The invitee opens **Create an account** from sign-in, enters the code, and sets their password. They then sign in with their invited email and assigned role. The invitation establishes the identity in Supabase Auth. Workspace access requires an active membership. A user with several memberships can choose a role at sign-in and use the membership switcher for their authorized scopes.

## Phase 12A GitHub production deployments

[Recover-IQ](https://recover-iq-tau.vercel.app) uses the existing `bharat7/recover-iq` Vercel Hobby project and the `atharvachaudhari1/Recover-IQ` GitHub repository. The Production environment tracks `phase-11/corporate-ui`. A reviewed push to that branch triggers a Vercel production build and assigns the permanent URL when the build is ready. Other branches use preview behavior. [Git deployment behavior](https://vercel.com/docs/git)

| Production setting | Value |
| --- | --- |
| Git branch | `phase-11/corporate-ui` |
| Framework and root | Vite, repository root |
| Install, build and output | `npm ci`, `npm run build:hosted`, `dist` |
| Node.js | `26.x` |
| Frontend mode | `hosted_synthetic` |
| Production variables | `VITE_RIQ_MODE`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

### Develop and release

```sh
git fetch origin
git switch phase-11/corporate-ui
git pull --ff-only origin phase-11/corporate-ui
git switch -c codex/short-feature
npm ci
npm run typecheck
npm run test:phase11
npm run build:hosted
```

Run the relevant local integration or browser suite for the change. Review the diff, commit, then use `git push -u origin HEAD` to publish the feature branch. Open a pull request targeting `phase-11/corporate-ui`. After review, merging into that branch triggers deployment. For a commit already reviewed on a local checkout of the production branch, use `git push origin phase-11/corporate-ui`. `main` is the historical branch.

### Verify each release

1. Confirm the expected SHA at the head of `origin/phase-11/corporate-ui` with `git ls-remote --heads origin refs/heads/phase-11/corporate-ui`.
2. Open [Vercel Deployments](https://vercel.com/bharat7/recover-iq/deployments). Confirm the GitHub source, branch, exact SHA, Production target and READY status. Open the deployment’s Build Logs for install and build details. `vercel inspect https://recover-iq-tau.vercel.app --scope bharat7 --logs` shows the logs for the deployment currently serving the alias.
3. Run `npm run test:hosted:smoke -- rjrgjipqgebxoqrilhvw https://recover-iq-tau.vercel.app` with the existing private synthetic credentials and Chrome. The smoke checks all five roles, protected routes, the production Supabase origin, payment and Firewall availability, and PWA offline reload. It does not submit a payment, run outreach or modify business data.

If a push has no deployment, check the exact GitHub commit, the Vercel GitHub App’s repository access, Production **Branch Tracking**, and the branch’s `git.deploymentEnabled` setting. Check for an Ignored Build Step and confirm that the commit author is linked to the Vercel owner when Hobby authorization requires it. If a build fails, inspect Build Logs, confirm the production variable names and targets, and push a reviewed correction. Review quota usage in the Vercel dashboard before retrying a quota-related failure. [GitHub integration troubleshooting](https://vercel.com/docs/git/vercel-for-github) · [Hobby limits](https://vercel.com/docs/plans/hobby)

For an authorized emergency rollback, use the Vercel production deployment menu or `vercel rollback <verified-phase-11-production-url> --scope bharat7` when that release is eligible. Verify the alias and rerun the read-only smoke. A rollback pauses automatic assignment, so restore production auto-assignment after reviewing and promoting the approved fix. [Vercel rollback](https://vercel.com/docs/deployments/instant-rollback)

This Git pipeline deploys the frontend. Changes to Supabase migrations, RLS, Edge Functions, schedules or secrets use the separate, controlled backend procedure above, with local migration evidence, a hosted dry run and explicit approval for the target.

## Phase 10B public frontend

The initial public frontend used a tracked-file archive of `phase-10/cloud-deployment` at `293c93d9cbfa99cb9133a992fb616099e6eedb4d` in the `bharat7` Vercel Hobby workspace. It was uploaded through the authenticated CLI. [Historical Vercel deployment](https://vercel.com/bharat7/recover-iq/A9nGdDZqUxRtCgbEaAsHga2BpMp4)

| Project setting | Production value |
| --- | --- |
| Framework | Vite |
| Install | `npm ci` |
| Build | `npm run build` |
| Output directory | `dist` |
| Node.js | `26.x`, as resolved from the release's `package.json` |
| Frontend variables | `VITE_RIQ_MODE=hosted_synthetic`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

The existing `vercel.json` supplies the SPA rewrite and security headers. Vite produces the manifest and service worker. On Supabase, Auth uses the public HTTPS origin as the site URL and its `/sign-in` URL as the redirect entry. Public signup stays disabled. The server-side `RIQ_APP_ORIGIN` uses the same HTTPS origin. The worker remains in hosted simulation.

Run the public browser and hosted workflow suites serially because they share scoped verification fixtures. They use the already provisioned synthetic accounts, private PostgreSQL settings and worker secret file described in Phase 10A. Install a supported Chrome browser for Playwright.

```powershell
npm run test:hosted:browser -- rjrgjipqgebxoqrilhvw https://recover-iq-tau.vercel.app
npm run test:hosted:workflows -- rjrgjipqgebxoqrilhvw https://recover-iq-tau.vercel.app
```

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
