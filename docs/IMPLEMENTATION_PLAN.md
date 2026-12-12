# Implementation and demonstration plan

This plan starts after the Phase 3 documentation review. Preserve the existing foundation. Keep migrations and seed data local until deployment is authorized. Each gate must have observable evidence and a clean safe fallback. “P0” and “P1” refer to [REQUIREMENTS_MATRIX](REQUIREMENTS_MATRIX.md).

## Phases and dependencies

| Milestone | Priority and dependencies | Deliverables and acceptance gate |
| --- | --- | --- |
| Phase 4 — tenants, permissions and intake | P0; requires Phase 3 review | Version baseline migrations and regenerate types, two synthetic organizations with staff and borrower principals (including two scoped L1 accounts for separate approval), role memberships/RLS, shell navigation, canonical CSV/API intake and read-only shared case timeline. Gate: same-account concurrent imports yield one case; two-account borrower remains distinct; role and cross-tenant reads/writes denied; Vite build passes. |
| Phase 5 — intelligence, assignment and compliance | P0; needs Phase 4 case versions and scopes | Rule-based explainable risk/default, lanes, assignment and capacity, audit chain genesis and Firewall with policy revisions, time/caps, dispatch outbox and blocked-action reasons. Gate: deterministic scores; eligible reassignment preserves capacity; blocked actions never dispatch; concurrency and audit tests pass. |
| Phase 6 — agent and borrower delivery | P0; needs Phases 4–5 and policy decisions | Worklist/history, mobile visit/GPS and notes, encrypted Dexie data and repeatable sync; borrower portal; SMS/WhatsApp/email adapters, promise/dispute flows and review queue. Gate: mobile offline evidence reconciles once on reconnect; revoked agent denied; several independent sessions converge and reviewed notes keep their original words. |
| Phase 7 — verification and operations | P0; needs authoritative case and policy, secure provider path and portal | Signed sandbox checkout, ledger, instant digital receipt, partial/EMI and invalid/mismatched event paths; scoped metrics and real-time invalidation, leaderboard, active field visibility, reconciliation and cost capture. Gate: invalid callback cannot close; valid duplicates produce one credit and consistent views; dashboard metrics match fixture math. |
| Phase 8 — differentiation and rehearsal | P1 with P0 requirements retained; needs accepted outcomes and scoped notes | Digital Twin, hardship review and regional mood, local multilingual speech processing, manager-approved learning/rollback and external checkpoint verification. Gate: simulations are reproducible and have zero effect on operational state; manager approval gates material decisions; all required features and integration modes rehearsed. |
| Pilot readiness outside the hackathon | Requires lender/legal review, capacity evidence and explicit authorization | Approved live policy, finalized provider contracts, incident and privacy processes, monitoring/backup/restore and performance validation, baseline/experiment design. Gate: measure approved targets separately from simulation; signed-off production rollout scope. |

Intake and tenancy precede all product features. Audit, idempotency and server policy are dependencies of scheduling and contacts. Start provider signing and mobile device feasibility checks early in isolated test setups and connect only after tenant/payment invariants exist. Payment evidence precedes settlements, promise fulfillment, dashboard and learning datasets. Useful local alternatives still route through production-shaped safety controls.

### Proposed 36-hour sequencing

Budget hours 0–7 for tenancy and intake, 7–14 for scoring, assignment, Firewall and audit, 14–22 for PWA flows, safe offline sync, promises/disputes and adapters, 22–29 for payments and verified dashboards, and 29–36 for differentiated demo, regression checks and rehearsal. Parallel workstreams can prepare the UI, local transcription, adapters and test fixtures against agreed contracts. Use checkpoint gates rather than elapsed-time claims. Any uncompleted mandatory item remains visible as pending; an integration fallback still needs an end-to-end test and is labeled appropriately. No paid service or unapproved live endpoint can buy back missed time.

## Testing strategy

Start with local Supabase and deterministic fictional tenants. Run lint/type/build checks when available, transactional SQL and integration tests against local services, policy and algorithm unit tests, and browser tests with separate accounts and network emulation. Retain version, seed, inputs, authoritative state, evidence IDs, browser observations and actual results. Verify flow on a physical GPS phone before claiming device coverage. Test the selected language samples with human review.

| Suite | Scope and proof |
| --- | --- |
| T00 — baseline | Reproducible npm install/build, landing route and preview, shell runs offline, Supabase client env checks and read-only connectivity. Validate SPA deep links once deployed. |
| T01 — identity, RLS and privacy | Each role allowed/denied as appropriate; two organizations, two scopes; direct reads, private storage, revoked grants, assignment change and subscription authorization. |
| T02 — intake | CSV/API ingestion, duplicates, stale version, multi-source aliases, one borrower/two accounts, import-key collision and parallel upserts. |
| T03 — risk, lanes and default | Table-driven scoring, threshold and missing-data cases, dynamic effects, deterministic rank, configurable count/amount flag. |
| T04 — allocation and field routing | PIN, DPD/risk, skills, proximity, performance and workload, capacity contention, estimated itinerary, overrides, expiry and reassignment. |
| T05 — field, mobile and sync | Device GPS permission/freshness, timestamp provenance, deferred drafts, user/tenant cache purge, out-of-order replay, expiry and loss of access. Include responsive/assistive visit-flow checks. |
| T06 — policy/contact | Policy bounds, transactional cross-channel caps, timing and notices, deny/allow, late policy changes, link scope, each channel sandbox/adapter and duplicate delivery prevention. |
| T07 — transaction verification | Valid/invalid raw signatures, wrong merchant/amount/currency, replay and concurrent capture, partial/full, receipt, reversal, withdrawal of unsafe state and browser callback denial. |
| T08 — promise and disputes | Cutoff and grace, partial, scheduled escalation once, discrepancies, late webhook corrections, owner's scope, concurrent status and resolution. |
| T09 — shared state and analytics | Multi-role sessions, Realtime reorder or disconnect, metric reconciliation, dashboard role scope, leaderboard attribution, empty states and ties. |
| T10 — sentiment | Ground-truth synthetic notes and multilingual labels, de-dup per person, city/state math, confidence and small-cell suppression. |
| T11 — language and hardship evidence | Original text and timestamp, local model or permitted fallback, typed recovery, uncertain transcript and constrained assistance/review. |
| T12 — audit | Canonical hashing, denied and accepted paths, event coverage, parallel hashing, attempted tampering, truncation, independent checkpoint and redaction. |
| T13 — intelligence and human review | Twin deterministic assumptions, cost/capacity, no side effects; hardship decision gates; learning holdout, rejection, stale data and rollback; safe AI fallback. |
| T14 — scale and safety | Synthetic branch-to-region workloads, query plans, keyset and bounded queues, quota/timeouts and local fallback; validate standard laptop/GPS-enabled phone. |
| T15 — rehearsals | Timed read-only evidence and interactive flows, mode labels, failure plan, independent sessions, responsive/keyboard checks; track any failed mandatory gate. |
| T16 — claims | Source-page verification, freeze baseline and cohort, reconcile proposed targets, label scenario estimates, commercial hypotheses and unverified external claims. |

Plateau and rollout evidence should record synthetic dataset size and configuration, active branch/portfolio scope, query shapes, end-to-end path timing and queue age. Use tested limits to choose pilot boundaries. Report measured values only with invocation, hardware, cohort and provider mode.

## Proposed online presentation workflow

Confirm time allotment and delivery format with organizers. As a rehearsal, prepare a short screen share using fixed synthetic participants and two authenticated role windows. Open with one account and one shared case. Import duplicate rows, show a stable single case and explain a high/low-risk split. Show a Digital Twin comparison as a forecast with assumptions. Demonstrate the Firewall denying a test contact and approving an eligible one. Verify sandbox or signed simulation payment, show one receipt and the same status across views. Mention what works locally, in sandbox and through adapters, then explain pilot-to-scale and measurement limits. Use submitted video only as supporting material if available and permitted.

Before presenting, confirm version/seed, run baseline and health checks and prepare live proof links without secrets. Keep a labeled recording or screenshots of the same tested run and a local rehearsal available if the hosted link, quota or network fails. Verbalize any substitution. Avoid exposing provider dashboards, private PDFs, dev credentials or real phone numbers during screen share.

## Proposed final hackathon demonstration

1. Intake synthetic overdue accounts twice, with a controlled invalid record. Compare row errors, one canonical case, DPD, default flag and high/low lane decisions, then open the same case in L2 and agent sessions.
2. Show allocation factors and reassignment/capacity. Compare Twin strategies with costs and workload. Show a blocked quiet-hours/cap request with audit evidence and a permitted low-risk nudge with provider mode.
3. On a GPS-enabled phone, check in during a permitted activity, disable network and capture a note in original language. Show the pending queue, reconnect, observe one accepted device operation and case revision, then approve a hardship option or divert a dispute.
4. Record two promises for different cases to show one honored and one broken using a disclosed seeded time fixture with server-time semantics. Route the broken case to the assigned manager. Demonstrate a scoped borrower portal and on-spot/link checkout with partial/EMI handling.
5. Show negative payment proof, then verified sandbox or explicitly simulated evidence. Replay event, display one posting and receipt, and show paid/closed only after full settlement across role views.
6. Open Executive metrics and city/state sentiment with denominators, prove agent progress uses accepted events, and verify one audit chain against an anchor or the disclosed local-only verifier. Compare candidate and baseline rules, then have the authorized independent manager approve a version and show audit/history.
7. Close with free-tier/demo boundaries, remaining gaps and planned measurement against the seven proposed pilot targets. Record actual demo outcome and failures.

Run the final demo offline backup and online path in rehearsal. If a provider fails, switch by adapter config with mode labels and restart scenario state from the seed using authorized demo setup. Never hardcode progress values or replace the verification step with a manual status edit.
