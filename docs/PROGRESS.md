# Recover-IQ progress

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
