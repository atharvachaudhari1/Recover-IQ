# Recover-IQ Phase 9 requirement audit

Phase 9 started at `bb362285d811d86e6dd6ac082d75386f5ecfe9ac` from `phase-8/recovery-rehearsal`. The review used the local 29-page official pack (FinTech PS01, physical pp. 1–5), the six-page submitted deck, application routes and workers, migration and database catalogs, documentation and acceptance suites. The references remain in the ignored local directory. The linked [requirement register](REQUIREMENTS_MATRIX.md) records each of the 63 rows and its evidence, including the seven official prose items and 39 presentation traces.

**Evidence labels** use local browser or database verification, local simulation, provider adapter checks with stubbed HTTP, deployment preparation, or pending pilot evidence. A signed simulation can establish ledger invariants. Provider dashboards, callback delivery and physical device behavior require external evidence.

## The 17 official essentials

| ID | Scope | Phase 9 evidence | Open condition |
| --- | --- | --- | --- |
| PS-01 | Canonical overdue intake | New account and borrower references through the CSV user interface, source-version and duplicate tests, same canonical ID across retries. | Core banking feed and pilot volumes. |
| PS-02 | Explainable priority | Versioned scoring and reasons, fresh high versus low DPD ordering and payment-driven recalculation. | Calibration against representative outcomes. |
| PS-03 | Field and self-cure | Eligible scoped field allocation and borrower portal for promises, disputes, support, payment and receipts. | External reminder-to-payment journey. Staff approval applies to field assignment. |
| PS-04 | Agent allocation | PIN and authorization filters, risk and DPD fit, workload, capacity and substitute-agent tests. Coarse visit reviews separate manager confirmation from device location. | A trusted case location feed and independently validated historical performance inputs for proximity and ranking. No automatic promotion of single visits. |
| PS-05 | Mobile agent worklist and log | Chromium mobile viewport, assigned case history, acceptance, replay and protected notes. | Physical handset and accessibility rehearsal. |
| PS-06 | GPS and time-stamped visit | Consented 0.01° device cells with accuracy and time, scoped Leaflet map, and an independent L1/L2 confirmation or insufficient-evidence decision. | Physical GPS quality and stronger presence evidence. The tile-free map includes an accessible record list. |
| PS-07 | Firewall and reminder links | SMS and email local adapters, test-mode WhatsApp linked template, policy recheck, caps, retry and signed callback checks. | Approved test template and allowlisted Meta test-recipient round trip. Delivery via SMS/email stays simulated. |
| PS-08 | Payment checkout and receipt | Signed local settlement, server-created Razorpay Test Mode orders and hosted links, receipts and refunds against stubbed HTTP and real local ledger. | Browser checkout against Razorpay's services and externally delivered callbacks. |
| PS-09 | Verified financial closure | Authenticated reconciliation, exact amount, expiry, duplicate and concurrent posting protections. Signed evidence drives case status. | Real Razorpay Test Mode capture, retry and refund verification. |
| PS-10 | Promise tracking | Authenticated borrower request, partial and full posting and refund reconciliation, deadline worker, manager work item. | Hosted schedule and lender-approved policy. |
| PS-11 | Live reporting | Scoped stored collections, ageing, cost, accepted activities, workload and Realtime invalidation with REST catch-up. | Hosted latency and audit of production cost and staffing denominators. |
| PS-12 | Weak connectivity | App shell precache, encrypted draft replay, bounded local lease and online reauthorization. Revocation clears cached access. | Physical device, storage and poor-network field rehearsal. |
| PS-13 | Role-restricted access | Scope enforced via RLS, column grants, authenticated target checks and scoped Realtime reads. | Hosted catalog and role smoke test. |
| PS-14 | Auditable compliance | Contact reservations, caps, quiet hours, claims and consent rechecks. Tamper-evident chain and separate operator checkpoint. | Lender approval for actual jurisdictions and provider acceptance. |
| PS-15 | Configurable default | Independent missed-EMI threshold tests and explicit insufficient-evidence handling. | Authoritative institution inputs and agreed definitions. |
| PS-16 | Individual and regional sentiment | Human-reviewed borrower mood, scoped distinct-person city and state aggregates and small-cohort suppression. | Representative cohort and reviewer validation. |
| PS-17 | Borrower words | Timestamped original-language notes, reviewed local Hindi/Marathi drafts from Phase 8 and typed hosted fallback. | Representative device speech quality. |

## Supplemental and presentation gaps

The matrix separately tracks PS-18–24 and PPT-01–39. Dispute ownership, received-activity leaderboard, approved policy feedback, shared case state, strategy simulation and branch-scoped operation have local evidence. Full core-system data taxonomy, independently calibrated agent performance and location inputs, operational route optimization, hosted rollouts, reference Gemini integration, native provider delivery and lender approvals remain open. The pitch's scale, financial impact, productivity, visit reduction, reporting reduction and commercial hypotheses have no measured pilot result. The hosted prototype work covers a Personal/Hobby-eligible demo. [Deployment gates](DEPLOYMENT.md)

## Findings and changes

| Finding | Resolution or guard |
| --- | --- |
| Every protected page used a loopback-only client. Local speech calls could become unsafe if reused with hosted sessions. | Central mode validation, HTTPS project restriction, local-only speech and a typed multilingual hosted path. |
| Payment, links and dispatch had local-only implementations and local-only wording. | Explicit modes, authenticated gateway reservations, narrow provider issuance, signed webhooks, provider re-read and accurate receipt/dispatch labels. Local simulator remains available. |
| Outcome and payment identity need separate deduplication and a transport retry must not create another provider checkout. | Shared locked ledger and distinct provider event/financial identifiers. Ambiguous creation keeps its reservation and goes to provider reconciliation. |
| Realtime filters alone do not authorize a subscription. DELETE sends can bypass row-level filtering in PostgreSQL Changes. | Publish only inserts and updates on the minimal case revision table, with RLS. Refresh scoped reads on reconnect and interval. |
| Previously cached case context could persist after assignment revocation or a case version changed. | Authorized scope checks during reconnect/focus and at bounded intervals. Rejected access purges that context and unauthorized drafts. Network errors preserve offline work until lease expiry. |
| Dashboard and evidence copy could overstate local-only behavior or imply independent GPS proof. | Explicit test/simulation labels, review state distinct from device report, scoped map and preserved observed/accepted timestamps. |
| A portfolio total could lose paise when the browser converted an aggregate string to a JavaScript number. | Format integer totals from exact decimal text and preserve the signed receipt amount, including sub-rupee refunds. |
| A provider worker could otherwise expose opaque references or treat network uncertainty as a safe re-send. | Limit browser grants, use normalized statuses and audit reasons, treat ambiguity as review, and retry only an explicit throttle within the reservation. |

## Security and privacy audit

The final local catalog has 42 public tables with RLS, 28 policies, two security-invoker views and 40 public security-definer RPCs. Anonymous users have no public RPC execute grant. The authenticated role has no table-level data mutation grant. Security-definer routines in the two application schemas pin search paths. The Realtime publication contains only `case_updates` with delete and truncate publication disabled. Browser identities get the minimal revision payload after RLS filtering. Existing regression tests exercise cross-tenant reads, grants, assignment revocation, missed permissions, sensitive fields, concurrent intake/assignment/settlement, short-lived offline authority and audit tamper detection.

The applicant data remains synthetic. Locally cached field packets use implementation-specific AES-GCM protection with a session-scoped key, browser expiration and a server lease. Same-origin script or an already unlocked device remains a trust boundary. For enrolled synthetic tenants, scheduled maintenance removes field lease records more than seven days after expiry and redacts original words and coordinates after 30 days, in bounded batches. It preserves accounting and the audit chain. This scope does not define lender retention, backup erasure, regulated hosting or banking certification.

Owner actions and Phase 10 acceptance commands are in [DEPLOYMENT.md](DEPLOYMENT.md) and [INTEGRATIONS.md](INTEGRATIONS.md). Keep providers and scheduled jobs disabled until their dedicated environment and scope have been reviewed.
