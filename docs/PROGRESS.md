# Recover-IQ progress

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
