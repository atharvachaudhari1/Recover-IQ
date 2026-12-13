# Phase 11 corporate UI implementation

The Phase 11 branch resumed at `def4af5` with an unstaged redesign and no Phase 11 commit. The handoff included the approved visual direction, 26 BEFORE captures, shadcn/ui primitives, the public and signed-in shells, all five role portals, substantial rewrites of the existing case workflows, and first implementations of the portfolio and L2 field overview pages. These implementations supplied the basis for the final screens.

The first TypeScript run found an unused import. The first browser run identified a separate sign-in blocker. After Auth accepted credentials, PostgREST rejected the unqualified relationship between memberships and organizations as ambiguous. The membership query now names the existing foreign key and projects the authorized organization name. The redesign also repairs focus loss on search and tab changes, duplicate interactive controls in policy summaries, the missing decision reason in the outbox, currency form resets, and visual and accessibility issues found in browser review.

## Route checklist

`:caseId` and `:receiptId` are the original UUIDs. The interface uses readable references with collision handling in lists and retains the original identifiers for navigation or copying. All related activities remain attached to the canonical case.

| Role | Route | Implemented interface and verification target |
| --- | --- | --- |
| Public | `/` | Banking landing page, recovery pipeline, role capabilities, synthetic mode disclosure, sign-in entry point and app-shell offline reload |
| Public | `/sign-in` | Labeled credentials, password visibility, loading and error feedback, session restore |
| Executive | `/executive` | Ledger-derived financial KPIs, DPD ageing chart and table, accepted field activity, regional snapshot and case queue |
| Executive | `/executive/cases`, `/executive/cases/:caseId` | Searchable ranked directory, financial summary, read-only explainable risk, default classification and case history |
| Executive | `/executive/portfolios` | Authorized branch and portfolio comparisons, financial table and grouped bar chart |
| Executive | `/executive/reports`, `/executive/sentiment` | Collection, cost, ageing and field rankings, plus regional coverage and small-cohort suppression |
| L1 | `/l1`, `/l1/cases` | Portfolio dashboard and queue, exact pending review counts, recent batches and peer-approval links |
| L1 | `/l1/cases/:caseId` | Risk and history, assignment and L1 override, Firewall, field and mood review, simulation costs and payment history |
| L1 | `/l1/cases/:caseId/pay`, `/promises`, `/disputes`, `/support` under the same case | Focused settlement, promise, dispute and support screens using the existing role rules |
| L1 | `/l1/receipts/:receiptId` | Scoped printable ledger receipt |
| L1 | `/l1/intake` | Authorized scope picker, file picker and drag-and-drop, sample CSV, 20-row preview, history and row outcomes |
| L1 | `/l1/strategies` | Editable assumptions, frozen comparison, recovery and cost chart, result cards and replay |
| L1 | `/l1/policies` | Structured editor and raw JSON, unknown-field round-trip, independent peer approval |
| L1 | `/l1/learning` | Retrospective evaluation, candidate editing, independent approval and rollback proposal |
| L1 | `/l1/audit` | Chain verification, external checkpoint comparison and filterable audit ledger |
| L1 | `/l1/reviews`, `/l1/support` | Disputes, broken promises, escalations and hardship review |
| L1 | `/l1/reports`, `/l1/sentiment` | Scoped reports, agent ranks and regional repayment mood |
| L2 | `/l2`, `/l2/cases` | Branch dashboard and ranked triage queue |
| L2 | `/l2/cases/:caseId` | Risk and history, eligible assignment, Firewall, evidence confirmation, mood review, simulation costs and payment history |
| L2 | `/l2/cases/:caseId/pay`, `/promises`, `/disputes`, `/support` under the same case | Focused branch workflows using existing role rules |
| L2 | `/l2/receipts/:receiptId` | Scoped printable ledger receipt |
| L2 | `/l2/assignments` | Field-lane assignment filters, workload and accepted activity cards, links into the authorized allocation workflow |
| L2 | `/l2/field` | Device-reported coarse GPS with visit filters and independent manager verification |
| L2 | `/l2/reviews`, `/l2/support` | Dispute resolution, promise escalation and hardship action queues |
| L2 | `/l2/reports`, `/l2/sentiment` | Branch-scoped reports and regional repayment mood |
| Agent | `/agent`, `/agent/cases`, `/agent/cases/:caseId` | Assigned-only mobile worklist and case workspace, risk, Firewall and activity history |
| Agent | `/agent/cases/:caseId/visit`, `/notes` under the same case | Lease preparation, consented coarse GPS, original-language typing and optional local speech draft review |
| Agent | `/agent/cases/:caseId/pay`, `/promises`, `/disputes`, `/support` under the same case | Assigned case workflows with server-enforced permissions |
| Agent | `/agent/receipts/:receiptId` | Receipt display for authorized assignments and unavailable state for other receipts |
| Agent | `/agent/sync`, `/agent/progress` | Encrypted case leases and drafts, reconnect and manual replay, personal accepted activity and workload |
| Borrower | `/borrower`, `/borrower/cases`, `/borrower/cases/:caseId` | Linked accounts, verified financial totals, borrower-visible history and task shortcuts |
| Borrower | `/borrower/cases/:caseId/pay`, `/promises`, `/disputes`, `/support` under the same case | Rupee entry, mode-labeled checkout, repayment promises, dispute submission and multilingual support |
| Borrower | `/borrower/receipts/:receiptId` | Verified printable payment and adjustment receipts |
| Protected fallback | Unknown, cross-role, cross-tenant and revoked case access | Restricted route, case unavailable and receipt unavailable states, backed by existing authorization |

Phase 11 changes presentation and interaction. The 20 migrations, generated database contract, Edge functions and offline storage module are inherited from Phase 10B. See the [requirements matrix](REQUIREMENTS_MATRIX.md) for physical source pages and the [acceptance suites](IMPLEMENTATION_PLAN.md#testing-strategy) for individual test cases.

| Flow | Acceptance trace |
| --- | --- |
| Scoped sign-in, directory, canonical history, protected routes | PS-01, PS-13, PS-21, PS-22, PS-24 · T00, T01, T02, T09 |
| Priority, lane, allocation and default | PS-02 through PS-04, PS-15 · T03, T04 |
| Field, GPS, typed notes and offline replay | PS-05, PS-06, PS-12, PS-17, PS-21 · T05, T11 |
| Firewall, policy approval and audit | PS-07, PS-14, PS-20 · T06, T12, T13 |
| Settlement, receipt, promises, dispute and support | PS-08 through PS-10, PS-18, PS-22 · T07, T08, T09, T11 |
| Dashboards, rankings and regional sentiment | PS-11, PS-16, PS-19 · T09, T10 |
| Digital Twin, human review and mobile rehearsal | PS-20, PS-23 · T13, T15 |

## Evidence and reproduction

The data-mutating checks use the disposable loopback scratch stack at API port 55431 and database port 55432. The fixture is the repository's deterministic Cedar and Lotus seed, with A001 for the route sweep and generated synthetic references for repeated workflow tests. Visual receipt evidence comes from an actual verified synthetic posting. The receipt PDF uses the browser's print media stylesheet. Figures in the Digital Twin use the saved simulation with seed 21 and the assumptions shown on the screen.

- TypeScript and the standard, local and hosted build profiles passed. The local workspace chunk measured 1,054.69 kB minified and 290.16 kB gzip. Vite reported its chunk-size warning.
- The local database applied 20 migrations, kept RLS on 42 public tables and passed schema lint. The 81 Phase 4–9 integration assertions passed across intake, authorization, audit, assignment, communications, field evidence, reporting, settlement and stubbed providers.
- `npm run test:browser:all` passed against implementation commit `1f534537`. It exercised all five roles, intake, routing, policy approval, audit, GPS and encrypted replay, borrower requests, signed partial and full payment, receipts, report refresh and strategy replay.
- Chromium checked 62 rendered views at 320, 390, 768, 1024 and 1440 px. The route sweep reported zero findings, including zero horizontal overflow, console errors or automated axe A/AA violations in the scoped checks. Axe-core 4.14.1 ran at 390 and 1440 px. Keyboard checks exercised tabs and drawer focus, and browser fault injection exercised loading, error, retry, search and denied states.
- BEFORE PNGs are in the Antigravity session folder `.gemini/antigravity/brain/a03bae4e-8478-47a5-a650-04eb5e0d1d65/scratch/screenshots/before`.
- AFTER PNGs, the browser-generated `receipt-print.pdf` and `route-results.json` are in that folder's sibling `after` directory. The PNG suffixes `390` and `1440` identify mobile and desktop.
- `npm run test:phase11` tests exact INR parsing, readable-reference collisions and preservation of unfamiliar policy data.
- `npm run test:phase11:browser` runs the route sweep against the built local preview and requires a seeded local stack and a verified synthetic receipt. Run `npm run test:phase7:browser` first to generate one through the signed simulator. Set `RIQ_UI_EVIDENCE` to an output directory and `RIQ_AXE_SCRIPT` to the local `axe.min.js` from axe-core for screenshots, print output and automated WCAG A/AA checks.

For normal local preview on a workstation with Node 22.12+ and Docker, run these commands in the repository root.

```sh
npm ci
npm run demo:start
npm run demo:seed
npm run build:local
npm run preview -- --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173`. Use `cedar.executive@example.test`, `cedar.l1@example.test`, `cedar.l2@example.test`, `cedar.agent@example.test` or `cedar.borrower@example.test` with the generated password from the ignored `.env.demo.local` file.

## Deployment boundary

The Git deployment flag in `vercel.json` disables automatic Vercel deployments for `phase-11/corporate-ui`. The original release instruction held production at Phase 10B pending approval. During final verification, Vercel reported a production deployment from the CLI for commit `1f5345370f1c42c46a23284169204be8fb1ea9ec`, ready on 2026-12-13 at 15:25:45 IST. A read-only request confirmed that the production alias serves the redesigned public page. The verification did not promote, roll back or authenticate against that deployment. [Production site](https://recover-iq-tau.vercel.app/) · [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

Testing covers loopback use and all three build profiles. Provider sandbox adapters are exercised with stubbed HTTP and authenticated local reconciliation. Physical-device GPS, manual screen-reader use, optional model-backed voice and production workflow acceptance require separate verification.
