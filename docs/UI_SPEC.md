# Proposed application interface

## Phase 8 application routes

- `/l1/strategies` compares seeded strategies and replays frozen results.
- `/l1/learning` compares and proposes evaluated policy revisions and rollback. `/l1/policies` handles independent approval.
- `/{l1,l2}/support` handles pending assistance requests. `/{borrower,agent,l1,l2}/cases/:caseId/support` files and tracks case support.
- `/{executive,l1,l2}/sentiment` shows scoped city/state evidence. Scoped L1 and L2 case details support label review for accepted notes.
- `/agent/cases/:caseId/notes` supports reviewed local audio drafts. `/l1/audit` compares a signed checkpoint's verified prefix with the current local chain.

## Phase 7 application routes

- `/{borrower,agent,l1,l2}/cases/:caseId/pay` creates or lists local simulation intents and follows refreshed balance and receipt state.
- `/{borrower,agent,l1,l2}/receipts/:receiptId` shows an authorized printable simulation receipt or refund adjustment.
- `/{executive,l1,l2}/reports` shows scoped collections, costs, ageing, field activity and activity-based ranks. `/agent/progress` shows the agent's own totals.
- Case detail pages receive scoped revision invalidation and requery their authorized snapshots. Managers can record local simulated cost evidence there.

## Phase 6 application routes

- `/agent/cases/:caseId/notes` and `/agent/cases/:caseId/visit` prepare field leases and capture original-language notes, call logs and optional coarse device position.
- `/agent/sync` lists prepared cases and encrypted drafts. The offline agent view opens the same workspace and reconnect submits pending work.
- `/{borrower,agent,l1,l2}/cases/:caseId/promises` and `/{borrower,agent,l1,l2}/cases/:caseId/disputes` provide scoped requests and status.
- `/{l1,l2}/reviews` lists scoped work and handles assigned dispute resolution.

## Phase 5 application routes

| Route | Implemented experience |
| --- | --- |
| Role roots and `/{executive,l1,l2,agent}/cases` | Authorized queue sorted by current assessment, with DPD and recovery lane. |
| `/{executive,l1,l2,agent}/cases/:caseId` | Current and historical priority assessments, factor contributions and independent default classification. L1/L2 additionally have candidates, workload, assignment history and review work items. L1, L2 and assigned agents can evaluate synthetic outreach and view the result. |
| `/l1/policies` | Scoped policy history, editable proposals, expiration and independent approval. |
| `/l1/audit` | Scoped events and server-side local chain check. |
| `/borrower`, `/borrower/cases/:caseId` | Borrower summaries and intake history. Database authorization excludes internal priority and management data. |

The inventory below describes the target interface. Shared drawers, checkout handoffs and recovery panels live within these routes. Browser role and organization selections drive navigation. Authorization comes from the backend.

## Page inventory and navigation

| Page | Route | Main components and outcome |
| --- | --- | --- |
| UI-01 | `/` | Existing public Recover-IQ landing. Proposed links to staff and borrower sign-in and synthetic demo explanation. |
| UI-02 | `/sign-in` | Protected role landing after Auth, organization/scope selector where authorized, invitation or borrower entry, recovery/error state. |
| UI-03 | `/executive` | Executive portfolio dashboard with KPI cards, trends, cohort and as-of filters, masked exception indicators. |
| UI-04 | `/executive/portfolios` | Branch/portfolio comparison, ageing buckets, scoped masked drill-down and cohort context. |
| UI-05 | `/executive/sentiment` | State and city trends with counts, coverage, suppression and table fallback. |
| UI-06 | `/executive/reports` | Scoped recovery/cost/export view, audit health and mode/evidence inclusions. |
| UI-07 | `/l1` | L1 regional dashboard with queues, performance, exceptions and freshness. |
| UI-08 | `/l1/intake` | CSV dry run/import results, API outcome review, duplicates, rejects and retry with bounded scope. |
| UI-09 | `/l1/strategies` | Twin cohort settings, assumptions and scenario comparison across collection, cost and capacity. |
| UI-10 | `/l1/policies` | Versioned configuration, policy coverage preview, rule reasons, reviewer workflow and activation. |
| UI-11 | `/l1/learning` | Proposal list, baseline/candidate comparison, approval, reject and rollback with safe decision reasons. |
| UI-12 | `/l1/audit` | Scoped evidence lookup, chain verification, checkpoint mode and escalated oversight. |
| UI-13 | `/l2` | Branch dashboard, upcoming and broken promises, recent activity and unresolved disputes. |
| UI-14 | `/l2/cases` | Prioritized filterable case queue, default/hold badges and actionable ownership. |
| UI-15 | `/l2/cases/:caseId` | Masked case workspace with history, scoring reasons, promises, payments, reviewed notes and permitted actions. |
| UI-16 | `/l2/assignments` | Eligible agent ranked options, reason breakdown, capacity, reassignment and conflict errors. |
| UI-17 | `/l2/field` | Scoped time/GPS evidence and accuracy, map and equivalent accessible event list. |
| UI-18 | `/l2/reviews` | Disputes, broken promises, hardship and transcript review queues with ownership and outcome audit. |
| UI-19 | `/agent` | Prioritized assigned worklist, DPD/risk reasons, status and sync freshness. |
| UI-20 | `/agent/cases/:caseId` | Minimal case history, actor-permitted quick actions, notes, promises and payment pending/confirmed states. |
| UI-21 | `/agent/cases/:caseId/visit` | Walk-up flow for consented GPS/time, accuracy, check-in outcome, call/visit log and permission fallback. |
| UI-22 | `/agent/cases/:caseId/notes` | Typed/local-language audio note, original transcript, review, timestamp and uncertainty. |
| UI-23 | `/agent/sync` | Pending, accepted, blocked, conflicted and expired operations, retry and refreshed case warnings. |
| UI-24 | `/agent/progress` | Own targets/progress and explainable, cohort-based ranking derived from accepted events and attribution rules. |
| UI-25 | `/borrower` | Clear status and accessible case selection, language, secure support and identity expiry. |
| UI-26 | `/borrower/cases/:caseId` | Minimal case summary and history, due amount, confirmed transaction totals, permitted assistance and payment entry. |
| UI-27 | `/borrower/cases/:caseId/pay` | Confirm amount/test mode, start hosted checkout/link, show pending, reconciled, partial and failed states. |
| UI-28 | `/borrower/receipts/:receiptId` | Scope-checked digital receipt, print/download and gateway provenance; render test labeling. |
| UI-29 | `/borrower/cases/:caseId/promises` | Amount/date confirmation, language-friendly summary and status view. |
| UI-30 | `/borrower/cases/:caseId/disputes` | Lodge dispute, attach permitted evidence and track scoped case status or response. |
| UI-31 | `/borrower/cases/:caseId/support` | Request help, review allowable repayment options after human approval, contact/language preference controls. |

Executive navigation uses Overview, Portfolios, Sentiment and Reports. L1 uses Overview, Intake, Strategies, Policies, Learning and Audit. L2 uses Overview, Cases, Assignments, Field and Reviews with case detail linked from the queues. Agent uses Worklist, Sync and Progress as bottom or compact mobile tabs. Case, Visit and Notes open from the selected case. Borrower navigation uses Cases, eligible actions in each case, Receipts from confirmed events, and Support. Maintain breadcrumbs or a predictable back affordance and preserve filters. Offer authorized scope switch and sign-out in an accessible account menu.

## Dashboards and status

- Display collection rate and underlying money totals, ageing bands with DPD definitions, cost per recovered case and modeled/actual flags, agent trend and confirmed live field activity. Use cohort, organization, portfolio, branch, role, currency and date parameters where authorized. Promise, dispute, audit and compliance cards show scope and safe drill-down. See [PROJECT_SPEC](PROJECT_SPEC.md) for formulas.
- Label source mode and last synced time next to data. Distinguish device-captured from server-accepted GPS and unverified from verified payments by text, icon and color. Regional mood shows coverage and suppression, with no inference for unsampled people. Ties on the leaderboard use deterministic ranks and eligibility denominators; show no ranking when data is insufficient.
- Use interactive Recharts only where filters and comparison improve the view. Provide a readable table and text synopsis of trends. Leaflet map is supplementary; equivalent evidence is reachable through a filterable list. Keep precision limited to authorized roles.

## Mobile field and borrower interactions

1. Agent selects the next eligible case, reads reasons and history, requests a compliant action and checks in. A one-handed form summarizes what GPS captures and confirms result. Device-denied locations staff can report as unverified with a reason. Photos/audio are optional bounded evidence and use the protected path.
2. Typed note records the borrower’s words. Voice permits source-language selection and recording indicator, transcript review/edit as a separate revision, pending/offline label, and typed fallback. If offline, allowed evidence remains local until server revalidation. Show access expiry and restore/replay failures clearly.
3. Agent can present a permitted test checkout link or initiate hosted on-the-spot flow online. Borrower uses a verified portal session or scoped payment link to confirm case and amount. Display verification pending after browser return. Show a durable receipt only for confirmed posting and show remaining due after partial settlement.
4. Borrower can schedule a promise and view its state, submit a dispute without needing to pay, and request hardship support. Show permitted human-reviewed options, accessible urgency and expected response channel. Avoid pressure cues, sensitive data in notifications and misleading case closure indicators.

## Shared states and accessibility

| Condition | Interface behavior |
| --- | --- |
| Loading | Keep navigation stable, use readable progress text, skeletons only for actual pending sections, preserve usable cached data with freshness label. |
| Empty | Explain absence, filters or eligibility, and show permitted next actions. Provide truthful empty graphs/rankings and distinct insufficient data. |
| Invalid or conflict | Inline field error, safe reason and retry/reload action; preserve draft when safe. Refetch canonical state after stale action. |
| Denied or expired | Show generic scope/expiry message, link appropriate sign-in/help, purge protected stale content, avoid confirming hidden record existence. |
| Offline | App remains usable for already authorized cached data and drafts; show queued operations, last successful sync, disabled network actions with reasons and recovery path. |
| Provider delay | Show pending result or labeled simulator, safe retry, and transaction/check-in trace ID where appropriate. Use server-posted state to move to confirmed. |

Use semantic landmarks and heading order, accessible names, visible keyboard focus, high-contrast text, explicit error associations and appropriate screen-reader announcements for queued or changed state. Make errors, severity, status and chart values independent of color. Keep controls comfortably tappable on phone, with usable layouts at 320 CSS px and text zoom; wider layouts use constrained columns or an accessible scroll area for tables. Respect reduced motion, keyboard and pointer parity, local language text expansion and date/number formats. Target WCAG 2.2 AA as an engineering goal, with keyboard, screen reader, contrast, zoom and responsive checks before claiming conformance. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
