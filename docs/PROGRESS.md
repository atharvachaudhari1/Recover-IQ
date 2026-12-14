# Recover-IQ progress

## Role selection and invited account setup

Email and password sign-in can open Executive, L1 Manager, L2 Manager, Recovery Agent or Borrower workspaces. The role selector uses the account's active memberships. **Create an account** redeems a Supabase Auth invitation and lets the invited user set a password. Workspace access still requires administrator provisioning. [Account setup procedure](DEPLOYMENT.md#invite-based-account-setup)

TypeScript, all three build profiles and the Phase 11 regression assertions passed. `npm run test:browser:all` passed against the disposable local Supabase stack. Chromium verified all five roles, rejection of an unassigned role, selection and restore for a user with two authorized roles, password confirmation, invalid and reused invitation rejection, and password sign-in after invited setup. The test confirmed that setup alone left the new account without workspace access. The 320 px invitation screen and desktop keyboard role selection were checked in the local preview.

## Phase 12A GitHub production integration

The synchronized Phase 11 tree reached GitHub as `164df627f2fa64a364abb686a5e4db022a7bd727` before enabling its Git trigger. The existing Vercel Hobby project was already linked to `atharvachaudhari1/Recover-IQ`. Production branch tracking moved from `main` to `phase-11/corporate-ui`. The production build uses the hosted Vite profile. [Production deployment runbook](DEPLOYMENT.md#phase-12a-github-production-deployments)

TypeScript, the hosted build, the three Phase 11 regression assertions and the read-only live baseline smoke passed. The smoke used existing synthetic identities for all five roles and exercised the PWA, authorization, payment simulation and Firewall availability without submitting actions.

GitHub push `6df494e03a080bf2ba4316de96d60cf47d1930cf` created Production deployment `dpl_2bz61e1Eooz2jSTm6AawyS7ufwFy`. Vercel recorded Git source type GitHub, branch `phase-11/corporate-ui`, and READY at 20:38:55 IST on 2026-12-13. Build logs confirmed `npm ci`, the hosted Vite mode and PWA output. The permanent alias pointed at this deployment. A fresh read-only smoke run on that alias passed desktop and mobile sign-in for all five roles, Supabase Cloud requests, protected routes, direct navigation and refresh, payment and Firewall availability, and offline app-shell reload. The existing Hobby plan, production variable scopes and Supabase schema were preserved. [Vercel deployment record](https://vercel.com/bharat7/recover-iq/2bz61e1Eooz2jSTm6AawyS7ufwFy)

## Phase 11 corporate UI

The redesign resumes Phase 10B at `def4af5` on `phase-11/corporate-ui`. The preserved design uses the Navy and Trust Blue palette, Geist typography, shadcn/ui controls and responsive role navigation. The release covers the public and sign-in screens, all five role portals, tabbed case workspaces and focused case tasks, portfolio comparison, branch assignments and GPS verification, governance, reporting, and printable simulated receipts. [Route checklist and evidence](PHASE_11_REPORT.md)

The existing loopback demo already contained prior synthetic test activity. An initial allocation run there failed its eligibility assumptions. The disposable scratch install replayed all 20 migrations and passed all 81 Phase 4–9 integration checks with a fresh Cedar and Lotus seed. Schema lint found no errors in `public` or `riq_private`. Three Phase 11 checks passed for exact INR conversion, shortened reference collisions and unknown policy settings.

TypeScript, all three build profiles and `npm run test:browser:all` passed on implementation commit `1f534537`. The browser route sweep covered 62 views across all five memberships at 320, 390, 768, 1024 and 1440 px, with zero automated findings. Axe ran at 390 and 1440 px. Local verification exercised permission errors, loading, empty and retry states, keyboard tabs and navigation, and the offline shell. The BEFORE images remain in the Antigravity evidence folder, alongside the Phase 11 AFTER captures and print proof. Manual screen-reader testing, physical-device GPS and optional model-backed speech were outside the local run.

The workspace JavaScript bundle is approximately 1.05 MB minified and 290 kB gzip. The build reports one oversized workspace chunk. This is a bundle measurement from local builds. It does not establish runtime performance in the field.

The project owner authorized and deployed Phase 11 commit `1f534537` through the Vercel CLI. The deployment was ready on 2026-12-13 at 15:25:45 IST. At that point, automatic Git deployment for the branch was still blocked. [Phase 11 deployment observation](PHASE_11_REPORT.md#deployment-boundary)

## Phase 10B public frontend

The [public HTTPS demo](https://recover-iq-tau.vercel.app) runs on Vercel Hobby from the verified `phase-10/cloud-deployment` commit `293c93d9cbfa99cb9133a992fb616099e6eedb4d`. Vercel passed the clean install and production build with Node.js 26 and published the Vite application and PWA assets. Supabase Auth now uses the production origin and its exact sign-in redirect. Public signup remains disabled.

Independent Chromium sessions passed sign-in and sign-out for the executive, L1 manager, L2 manager, agent and borrower. They checked the reports, field workspace and borrower portal, protected direct navigation, and denied cross-role and cross-tenant access. The layout checks used desktop and mobile viewports. The service worker served the public app shell during an offline reload. The field workflow replayed an offline draft once and purged a draft when access was revoked.

The public browser suite passed CSV intake, ranking, assignment, Firewall denial, signed synthetic partial and full settlement, idempotent settlement replay, receipts, reporting, audit verification and Digital Twin assumption changes. Hosted API checks also confirmed duplicate-safe re-import, default classification, reassignment, promise and dispute routing, Firewall holds and caps, and independent manager approval and rollback. The executive dashboard refreshed after a scoped Realtime event. The unrelated tenant received no event. Supabase Cron dispatched a labeled local simulation and escalated a synthetic overdue promise.

The deployment used the existing synthetic Supabase project and added no paid services. Coverage maps to [PS-01 through PS-04, PS-12 through PS-15, PS-18, PS-20, PS-22 and PS-23](REQUIREMENTS_MATRIX.md#official-fintech-ps01-requirements). Reproducible browser and hosted checks are documented in the [Phase 10B deployment runbook](DEPLOYMENT.md#phase-10b-public-frontend).

## Phase 10A hosted backend

The dedicated Free project `rjrgjipqgebxoqrilhvw` is running PostgreSQL 17.12 in Mumbai. After owner approval, all 20 planned migrations applied and the hosted catalog matched the tested local reference, including 42 public RLS tables, 28 policies, 40 public security-definer routines and the scoped Realtime publication. All 79 application routine definitions matched after normalizing line endings.

The initial seed created two synthetic organizations, eight cases and 18 demo identities covering all five roles. Public signup is disabled. The `delivery-worker` is active in `hosted_synthetic` mode. Supabase Cron invokes it once per minute with a Vault token. Successful Cron runs and HTTP responses were observed, including the dispatch of a labeled local simulation and escalation of a synthetic overdue promise.

Hosted API verification passed across separate users for role access, tenant isolation, canonical intake replay, default classification, assignment and reassignment, promise and dispute routing, Firewall holds and caps, scoped Realtime delivery, independent policy approval and rollback, and audit write denial. The hosted Edge checkpoint was signed with an independent Ed25519 key, matched the database prefix, and rejected tampered bytes.

Chromium against the hosted backend passed CSV intake, ranking, field capture, offline replay, stale-draft purging, signed partial and full settlement, payment replay, receipts, report totals and Digital Twin assumption changes. An independent executive browser session displayed the resulting hosted report total of ₹2,813.00 in simulated settlement. The locally running hosted Vite profile authenticated and read case data with Docker API traffic blocked.

TypeScript and the standard, hosted and Docker build profiles passed. The local Docker database remained available as a fallback. The work incurred ₹0 in incremental charges. Authorization for the frontend deployment is a separate stage. [Deployment and verification commands](DEPLOYMENT.md#phase-10a-cloud-database-gate)

## Phase 10A cloud preflight

The deployment branch was based on verified Phase 9 commit `0086b7b6819b7c90ca1fe277ca8480c33491ea89`. The Phase 2 candidate responded to the public Auth health check. Public signup was enabled, PostgREST returned `PGRST205` for the organizations relation, and the delivery-worker gateway returned `NOT_FOUND`. A separate hosted Vite profile and repeatable SQL inventory and catalog checks are available. The latter checks were exercised on the loopback Phase 9 database.

Authenticated inspection through the project-specific Session pooler verified PostgreSQL 17.12 and found zero application tables, migration versions, Auth users, Storage buckets and objects. The roles, schema and data dumps are encrypted in the ignored operator directory and passed a decryption and checksum round trip. The CLI dry run listed all 20 existing migrations, with no role or seed changes. A second read-only inventory found no changes after the preview.

This was the approval evidence used before the hosted changes described above. [Cloud database gate](DEPLOYMENT.md#phase-10a-cloud-database-gate)

## Phase 9 integration readiness

Phase 9 extends the Phase 8 baseline with explicit environment modes, Razorpay Test Mode and WhatsApp adapters, a signed hosted simulator, a scheduled maintenance worker, and a cloud fixture and checkpoint workflow. Browser case access still uses the existing typed Supabase client and database responsibility boundaries. The external provider tests stub HTTP while exercising the actual local database and audit chain. No Vercel or Supabase Cloud deployment, provider message or transaction was performed.

The acceptance run imported a new three-row synthetic CSV through the normal mobile browser UI. It verified case and borrower creation, priority ordering, eligibility and workload rank, offline cache purge after assignment revocation, a denied template, signed partial and full postings, the printable receipt, derived report totals, the audit chain and changed Digital Twin assumptions. Chromium also exercised scoped visit review and Leaflet markers with emulated location.

Both the clean local install and the seeded Phase 8 upgrade reached 20 migrations with RLS on all 42 public tables. The upgrade preserved all eight starting fixture cases. Each database profile passed the 75 existing checks and six Phase 9 checks. The Chromium suite, both build profiles, TypeScript, schema lint, Edge entry point checks and npm audit passed locally. Build, schema and hosted smoke instructions are in [Deployment](DEPLOYMENT.md). See [the requirement audit](FINAL_REQUIREMENT_AUDIT.md) for coverage and [the demo runbook](DEMO_RUNBOOK.md) to reproduce the local flow.

## Phase 8 recovery rehearsal

The Digital Twin saves a frozen scoped cohort and estimates digital-first, field-first and rules-based plans with editable assumptions. L1 can replay a saved run, evaluate policy changes and propose rollback through a new version. Borrower support preserves original words and exposes options after manager approval. An open support request pauses contact and field allocation without increasing the priority score. Reviewed notes feed individual and regional mood views. Sparse cohorts stay suppressed.

### Rehearse locally

1. Start the loopback stack, apply migrations and seed with the commands below. Sign in as `cedar.l1@example.test`, using the local password from `.env.demo.local`.
2. Open **Strategies**, choose Branch 1 / Portfolio 1, set assumptions and compare. Replay the saved snapshot to check reproducibility. The displayed rupee figures and workload are estimates from fictional cases.
3. Open **Policy learning**, load the current revision, change a weight, compare and propose it. Approve the new revision as `cedar.l1peer@example.test` in a separate profile. A rollback follows the same independent approval.
4. In the borrower profile open an owned case and request repayment support. In the L2 profile review the original statement and approve or decline the suggested next step. For mood, a scoped manager reviews accepted notes. The executive view shows only sufficiently large groups with review coverage.
5. See [local voice and checkpoint instructions](#local-voice-and-checkpoints) for the remaining rehearsal steps.

```sh
npm ci
npm run demo:start
npx supabase migration up --local
npm run demo:seed
npm run dev
```

### Local voice and checkpoints

Create a Python virtual environment outside the repository, then install `scripts/requirements-voice.txt`. Download the multilingual Faster-Whisper Small model to a local directory before starting the worker. Set `RECOVER_IQ_VOICE_PYTHON` to that environment's Python executable and `RECOVER_IQ_MODEL_PATH` to the model directory. Run `npm run demo:voice`. In an assigned agent case, prepare field capture, open **Draft from local audio**, upload or record synthetic audio, then review and apply the text. The worker runs on loopback, checks the agent's authorized case and discards uploaded audio after processing. Hindi and Marathi drafts receive a Devanagari script check. Typed capture remains available if the model fails or the draft needs correction.

The following examples use the Git-ignored `secrets/` directory. Create it first and keep the private signing key and trusted public key under separate operator control where independence is required.

```sh
npm run demo:checkpoint -- keygen secrets/audit-private.pem secrets/audit-public.pem
npm run demo:checkpoint -- export ORGANIZATION_UUID secrets/audit-private.pem secrets/audit-checkpoint.json
npm run demo:checkpoint -- verify secrets/audit-checkpoint.json secrets/audit-public.pem
```

In **Audit**, compare the sequence and SHA-256 from a verified manifest to the local prefix. The browser check compares the database prefix. The CLI also checks the external Ed25519 signature against the supplied trusted public key.

### Verification commands

```sh
npx supabase db lint --local --schema public,riq_private --level warning
npm run test:integration
npm run test:phase5
npm run test:phase6
npm run test:phase7
npm run test:phase8
npm run typecheck
npm run build
npm run build:local
npm run test:browser:all
python scripts/make-synthetic-speech.py PATH_TO_LOCAL_FIXTURES
node scripts/test-voice-local.mjs PATH_TO_LOCAL_FIXTURES
```

Set `RECOVER_IQ_VOICE_FIXTURES` to the generated fixture directory when running the browser suites to exercise the Hindi upload. The voice API smoke test takes a directory with known-good `hi.wav` and `mr.wav` clips. The language check used a synthetic Hindi clip and a public Marathi reading excerpt. The Marathi synthetic clip produced a wrong-script draft on the Small model and exercises the typed fallback when passed as the optional third script argument. The public excerpt and model files stay outside the repository and case records. [Google FLEURS dataset](https://huggingface.co/datasets/google/fleurs)

All 75 database tests and the Chromium suite across Phases 4–8 passed. TypeScript, both Vite builds and schema lint passed. The clean stack applied 15 migrations and enabled RLS on all 40 public tables. The signed Ed25519 manifest passed signature, prefix and local chain verification. Speech accuracy, physical-device geolocation quality and operating performance on representative data remain pilot validation items.

## Phase 7 verified settlement and reporting

A local signed sandbox event is the source of settlement in the demo. A borrower, assigned agent or scoped manager creates an intent. Run `npm run demo:payment -- INTENT_UUID` to post it through the local signer and verifier. The payment screen labels the mode and lists verified receipts. Make one partial payment, then create a second intent for the remaining amount to show the shared case switch to paid. A signed refund references the capture's financial UUID and generates a separate adjustment receipt. Payment service credentials and external checkout remain outside this local demo.

Managers can record simulated costs from a case. Executive, L1 and L2 reports use authorized case cohorts, recorded cost and verified credits. The agent progress page shows the signed-in agent's accepted activity and workload. Scoped Realtime messages carry only case identity, tenant and revision. Clients refetch authorized data. Case details also recheck scope periodically.

```sh
npm run demo:start
npx supabase migration up --local
npm run demo:seed
npx supabase db lint --local --schema public,riq_private --level warning
npm run test:integration
npm run test:phase5
npm run test:phase6
npm run test:phase7
npm run typecheck
npm run build
npm run build:local
npm run test:phase7:browser
```

The Phase 7 database suite passed 11/11 checks. It tested malformed signatures, direct browser denial, concurrent posting, distinct-event financial deduplication, partial and full payments, signed failure and refund, shared case balances, scoped metrics and Realtime isolation. The Phase 7 browser walkthrough passed with separate borrower, manager and executive sessions. A clean Supabase start applied all 11 migrations and enabled RLS on all 35 public tables. TypeScript, both builds and schema lint passed. External checkout still requires authorized gateway test credentials.

## Phase 6 field and borrower delivery

The field workflow records original-language notes, call logs and consented coarse browser positions. An assigned agent prepares a time-limited case snapshot online, then captures drafts from **Field sync**. The pending data uses encrypted Dexie storage. Reconnect replays through the original operation UUID under current server scope and case version. Managers read accepted evidence, and the borrower can track their own promises and disputes.

- Open an assigned case as `cedar.agent@example.test`, choose **Call and note capture** or **Visit check-in**, then **Prepare field capture**. Open **Field sync** to use the prepared case offline. The loopback demo's password and startup instructions are below.
- As `cedar.borrower@example.test`, open a case and save a future promise or submit a dispute. Sign into `cedar.l2@example.test` separately, open **Review queue**, and resolve the dispute. An open dispute blocks simulated contact through the existing Firewall.
- `npm run demo:escalate` scans overdue promises and creates one scoped review item per broken promise. Field location, communications and due dates use the disclosed synthetic environment. The outbox uses the existing local simulation.

```sh
npx supabase migration up --local
npm run demo:seed
npx supabase db lint --local --schema public,riq_private --level warning
npm run test:integration
npm run test:phase5
npm run test:phase6
npm run typecheck
npm run build
npm run build:local
npm run test:phase6:browser
```

Verification passed on the upgraded local stack. Phase 4 and Phase 5 database suites passed 15/15 and 30/30. The Phase 6 suite passed 12/12, including leases, exactly-once replay, notes privacy, coarse location permission, stale and revoked leases, ownership, promise deadlines, dispute routing and separate holds. All three browser suites passed. Phase 6 Chrome used synthetic coordinates at a 390 px viewport and verified encrypted drafts after an offline reload. TypeScript, both builds and schema lint passed. A separate clean stack applied nine migrations and enabled RLS on all 29 public tables. Speech-to-text, verified settlement, provider delivery and physical device verification remain pending.

## Phase 5 recovery intelligence

Phase 5 extends `fb84c79` on `phase-5/recovery-intelligence`. Available lender inputs produce a versioned priority score and a separate default assessment. Managers can assign or reassign a qualified agent, propose and independently activate policies, and verify the local audit chain. Scoped outreach commands produce a real Firewall decision. Eligible jobs can be processed by the local simulator. Phase 5 uses only fictional tenants and local services.

### Phase 5 demo

Use Docker, Node 22.12+ in the 22.x series or Node 24+, and npm.

```sh
npm ci
npm run demo:start
npx supabase migration up --local
npm run demo:seed
npm run dev
```

Sign in as `cedar.l1@example.test` using the password in the ignored `.env.demo.local`. Open a high-risk case with qualified candidates to see factor contributions and assign the recommended agent. Submit a permitted SMS reminder with template `demo-v1` for a seeded borrower. Run `npm run demo:dispatch` in a separate terminal and reload the case to see the recorded simulation. A newly imported borrower has no permission evidence and receives a denial. The seeded policy has a full-day contact window for the local demo. Adjust its window in a proposal to exercise time-based blocking.

Open **Policies**, expand **Propose revision** for Branch 1 / Portfolio 1, edit the existing configuration JSON and enter an expiry. Sign into `cedar.l1peer@example.test` in a separate browser profile to approve the proposal. The `cedar.l1second@example.test` reviewer has Branch 2 / Portfolio 2. In **Audit**, verify the server-calculated chain. [Algorithms and policy values](ALGORITHMS.md#phase-5-implementation) · [Security boundaries](SECURITY.md#phase-5-enforced-controls)

### Phase 5 acceptance evidence

| IDs | Evidence |
| --- | --- |
| 1–9 | Deterministic score and queue, band and lane thresholds, trusted change-driven scoring, neutral missing evidence, invalid configuration rejection, independent default and factor explanations. |
| 10–16 | Ranked eligible candidates, available effort and capacity contention, old-agent denial after reassignment, no-agent work item, tenant and role restrictions, qualified L1 overrides. |
| 17–25 | Inclusive/exclusive contact times, cross-loan and cross-channel limits, parallel reservations, expired policy and revoked authority, blocked/review dispatch prevention, policy changes and operation replay, separate approval. |
| 26–30 | Valid chain, concurrent appends, direct mutation denial, changed content/link/sequence detection, sensitive-text exclusion. |
| 31 | Data-preserving Phase 4 upgrade and separate clean migration replay. |
| 32 | Chrome exercised risk detail, assignment, Firewall, simulated dispatch, independent L1 approval, audit verification and borrower privacy. The five-role Phase 4 browser walkthrough also passed. |
| 33 | TypeScript and both Vite build profiles passed. |

```sh
npx supabase db lint --local --schema public,riq_private --level warning
npm run test:integration
npm run test:phase5
npm run typecheck
npm run build
npm run build:local
npm run test:phase5:browser
```

Schema lint reported zero findings. Run the integrations sequentially because both suites write evidence to the demo database. Tests add synthetic records with unique source references so they can be rerun. Historical evidence remains available. Case inputs, contact permission and agent evidence currently enter through trusted local provisioning. Payment-backed balances, verified outbound delivery, automated evidence acquisition and refresh, and independent audit anchoring remain future work.

## Phase 4 verified locally

On 2026-12-12 all 17 Phase 4 acceptance checks passed on the dedicated local Supabase project `recover-iq-phase4`. The development branch starts at Phase 3 commit `2faa806`. The public landing page still works independently. Sign-in opens the case list for the active membership. Each role has a case detail route with a read-only intake timeline. L1 managers also have CSV intake, batch history and row results.

### Local demo

Use Node 22.12+ in the 22.x series or Node 24+, npm and running Docker on a trusted workstation. The browser check also requires Google Chrome. See the [host port findings](SECURITY.md#local-demo-limitations) before starting the demo on a shared network. From the repository root run the following commands.

```sh
npm ci
npx supabase start
npm run demo:seed
npm run dev
```

Open the URL printed by Vite and select **Sign in**. Use `cedar.l1@example.test` with the locally generated password in `.env.demo.local`. The email pattern is `<organization>.<account>@example.test`. Choose `cedar` or `lotus` and one of `executive`, `l1`, `l1peer`, `l2`, `agent`, `borrower` or `borrower2`. Open a separate browser profile for a second session. Each organization has two branch/portfolio pairs. L1 and Executive can read both, L1 peer and L2 have the first pair, the agent has A001, and the first borrower has A001 and A002. These are synthetic accounts. The independent L1 accounts support future approval tests.

For the intake walkthrough choose **Case intake**, choose Branch 1 / Portfolio 1, select `scripts/demo-intake.csv`, inspect the preview and import. Repeating a file produces row results linked to the original cases. The seed can be rerun against the same stack. Preserve its ignored local password and key files between runs. The seed writes the loopback publishable configuration to `.env.development.local`; restart Vite after seeding. The browser accepts only a loopback Supabase origin for the workspace.

### Acceptance evidence

| Check | Result | Observation |
| --- | --- | --- |
| 1. Shared canonical case | Pass | Separate L1 and L2 sessions read the same case UUID. |
| 2. Organization isolation | Pass | A Lotus L1 session cannot read Cedar's case or history, update it or import into Cedar. |
| 3. Agent scope | Pass | The assigned case is visible and an unassigned case returns zero rows. |
| 4. Borrower scope | Pass | The linked borrower can read their case and cannot read the other borrower's case. |
| 5. Privilege escalation | Pass | Direct role edits, agent imports and out-of-scope manager imports fail. |
| 6. Repeated imports | Pass | Replaying the same key returns the same batch. A normalized duplicate under a new key retains the case UUID. |
| 7. Concurrent imports | Pass | Two L1 sessions submit different keys for one account concurrently. One row is created and one is a duplicate of that case. |
| 8. Multiple accounts | Pass | Two account references for one borrower return distinct case UUIDs. |
| 9. Invalid rows | Pass | A mixed batch creates its valid case and records an error for the invalid row. |
| 10. Key conflict | Pass | Changed content under the same key is rejected even with the original claimed digest. |
| 11. Stale versions | Pass | A newer DPD persists. Stale, divergent and balance-changing rows preserve the accepted values and open status. |
| 12. Direct database access | Pass | Anonymous REST reads and authenticated direct history writes are denied. |
| 13. Revocation | Pass | A previously signed-in manager loses read and import access after membership revocation. |
| 14. Borrower privacy | Pass | Direct reads of the encrypted fixture fail for all five roles. |
| 15. Clean migrations | Pass | Local reset applied three migrations. SQL verified RLS on all 13 tables and rejected a cross-organization FK update. |
| 16. Frontend regression | Pass | Built preview and offline landing reload passed in Chrome. All five roles signed in, restored a session, opened cases/history and signed out at a 390 px viewport. L1 imported a CSV and saw the malformed row result. Other roles saw the restricted-page state. |
| 17. Type checking and builds | Pass | TypeScript, the production build and the production bundle built with local demo configuration succeeded. |

The integration suite signs in through real local Supabase Auth and uses PostgREST. Privileged fixture setup and schema assertions run against the named local Docker database. Integration runs add synthetic records with unique account references. Run the commands below after seeding. The browser suite starts its own preview on port 47624. The repository defines no separate JavaScript lint script.

```sh
npx supabase db lint --local --schema public,riq_private --level warning
npm run test:integration
npm run typecheck
npm run build
npm run build:local
npm run test:browser
```

The schema lint returned zero findings. During bootstrap, `npx supabase db reset --local` verified replay on this disposable database, followed by `npm run demo:seed`. Resetting clears local data. TypeScript definitions came from `npx supabase gen types typescript --local`. The normal production build takes its default Vite environment. Use `build:local` to exercise the demo against local credentials. To stop this local project and preserve the database, run `npx supabase stop --project-id recover-iq-phase4`.

The final run repeated seeding, schema lint, all 15 integration checks and the five-role browser suite after a data-preserving restart. The stack was then stopped with its volumes preserved. Both development ports were clear after shutdown.

### Remaining scope

One lender namespace per organization, INR and bounded intake batches define this demo. History covers accepted intake creation and updates. The UI shows up to 50 recent batches and case lists use the API row limit. Realtime invalidations, paginated queues, partner onboarding, key management and retention are pending. Only the application shell is available offline. See the [implemented database](DATABASE.md) and [authorization boundaries](SECURITY.md).

Phase 5 can build explainable DPD/default rules, scoped agent assignment with capacity checks, and an audited contact-policy decision before any dispatch. Gate those changes on deterministic scoring, concurrent assignment and blocked-action tests.

## Phase 3 historical snapshot

Review date: 2026-12-12. Phase 3 defines development specifications and acceptance evidence. The Phase 2 baseline commit is `ff17598eeb4d5d1000fe8a493bbc4cd7ec1be3ae`.

### Completed milestones

| Milestone | Evidence |
| --- | --- |
| Phase 1 — frontend foundation | React/Vite/TypeScript, Tailwind/shadcn, React Router, single landing route, existing UI and integration dependencies and Workbox app-shell build. |
| Phase 2 — Supabase connectivity and repository | Lazy typed client with URL and publishable-key validation; ignored local environment and placeholder example; successful read-only SDK Storage and Auth settings HTTP 200 in Phase 2; main branch pushed and verified at Phase 2 baseline. The public schema type is empty and migration/Edge directories contain tracking markers. |
| Phase 3 — architecture and traceability | Visually reviewed physical FinTech pp. 1–5 of the official pack and all six deck pages, including the embedded architecture, business canvas and impact graphics. The two PDFs are local-only. Ten Markdown documents record 63 trace items, 37 proposed tables and 31 application pages including the existing landing route. |

### Verification at the end of Phase 3

- Phase 3 `npm run build` completed successfully with Vite 8.4.2 and Vite PWA 2.0.0. TypeScript build passed and Workbox emitted the generated worker with 14 entries. The prior Phase 2 browser check verified dev and production-preview rendering and app-shell offline reload; that is historical evidence.
- Phase 2 checks verified clear configuration errors for missing values, unsupported URL configurations and server-only keys. The Supabase REST schema root returned its expected restricted status with a publishable key. Phase 3 did not repeat hosted Supabase calls.
- `git check-ignore` confirmed both reference file paths match `/references/`; `git ls-files -- references` returned no tracked PDFs.
- The documentation check passed for source hashes/page locators, all 17 official essentials and seven pilot-target values, unique trace/test IDs, links and anchors, route counts, the ER entity inventory and Markdown hygiene.
- Product-level test suites in the implementation plan are proposed. No metrics, capacity, independent compliance status or pilot outcomes have been measured or achieved in Phase 3.

### Pending at the end of Phase 3

| Area | Current gap |
| --- | --- |
| Platform | Auth, role screens, protected APIs, migrations, RLS, subscriptions, analytics and recovery workflow are pending. Only the public landing page and PWA shell render today. |
| Integration | Razorpay Test Mode, messaging sandboxes, Vercel demo deploy, OpenStreetMap view, optional Gemini, local speech worker and offline data workflows require implementation and validation. |
| Evidence | The official pack contains expected outcomes and essentials but no scoped scoring rubric. Deck projections and financial estimates await verification. Source ambiguities are listed in [PROJECT_SPEC](PROJECT_SPEC.md#source-gaps-and-design-resolutions). |
| Privacy and policy | Lender-approved policy values, contact basis, notices, retention, language coverage, scope-role assignments and reconciliation rules are needed before any live pilot. The prototype uses synthetic data only. |
| Engineering risk | Untrusted network, delayed webhooks and inaccurate GPS, replays and reassignment, tenant/time-zone policies, language quality, quota limits and audit anchoring all require verification beyond the foundation. |

### Architectural decisions

- Make the portfolio-owned case canonical per normalized account identity. Preserve confirmed partial credit and use gateway reconciliation for final status.
- Keep TypeScript/React/PWA and Supabase. Use narrow Edge commands, transactions, RLS, scoped DTOs, versioned policies, a database outbox and scoped Realtime invalidation.
- Keep offline data minimal and encrypted with explicit expiry and replay receipts. Allow offline capture and require server authorization for new external actions. Keep primary evidence and derived assessments separate.
- Prefer explainable deterministic algorithms and human approval for learning and material hardship decisions. Run sandbox providers and deterministic simulations through shared safety invariants with mode-specific credentials and UI labels.

The next milestone selected at Phase 3 close was to implement and test tenant membership, RLS, canonical intake and one shared case across separate sessions on a local synthetic Supabase database before adding collection actions.
